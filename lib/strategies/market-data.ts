import { HyperliquidClient } from "@/lib/trading/hyperliquid"

const client = new HyperliquidClient()
const HOUR_MS = 3_600_000
const FUNDING_CHUNK_MS = 20 * 86_400_000

export interface MarketBar {
  t: number
  o: number
  h: number
  l: number
  c: number
  v: number
  funding: number
}

export interface MarketSeries {
  coin: string
  bars: MarketBar[]
}

export const TOURNAMENT_COINS = ["BTC", "ETH", "SOL"] as const

/**
 * Load 1h candles and hourly funding for one perp. Funding history is capped
 * by the venue (~500 points), so fetch 20-day chunks and dedupe by hour.
 */
async function withRetry<T>(loader: () => Promise<T>, attempts = 3): Promise<T> {
  let lastError: unknown
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await loader()
    } catch (error) {
      lastError = error
      if (attempt < attempts - 1) {
        await new Promise((resolve) => setTimeout(resolve, 750 * (attempt + 1)))
      }
    }
  }
  throw lastError
}

export async function loadMarketSeries(coin: string, days = 90): Promise<MarketSeries> {
  const candles = await withRetry(() => client.candles(coin, "1h", days))
  if (candles.length < 200) {
    throw new Error(`${coin}: not enough candles (${candles.length})`)
  }

  const start = candles[0].t
  const end = candles[candles.length - 1].t
  const fundingByHour = new Map<number, number>()

  for (let from = start; from <= end; from += FUNDING_CHUNK_MS) {
    const to = Math.min(from + FUNDING_CHUNK_MS - 1, end)
    try {
      const points = await withRetry(() => client.fundingHistory(coin, from, to), 2)
      for (const point of points) {
        fundingByHour.set(Math.floor(point.time / HOUR_MS), point.fundingRate)
      }
    } catch {
      // Funding is optional for a price-only run; missing hours are zero.
    }
  }

  return {
    coin,
    bars: candles.map((candle) => ({
      t: candle.t,
      o: candle.o,
      h: candle.h,
      l: candle.l,
      c: candle.c,
      v: candle.v,
      funding: fundingByHour.get(Math.floor(candle.t / HOUR_MS)) ?? 0,
    })),
  }
}

export async function loadTournamentMarket(days = 90): Promise<MarketSeries[]> {
  // Sequential on purpose: 18 concurrent info calls trip the venue's rate
  // limiter and surface as 10s timeouts.
  const series: MarketSeries[] = []
  for (const coin of TOURNAMENT_COINS) {
    series.push(await loadMarketSeries(coin, days))
  }
  return series
}

/**
 * Long-window validation data. Hyperliquid retains only ~5,000 1h candles
 * (~209 days), but ~5,000 4h candles cover ~833 days. v2 is therefore a 4h
 * proxy: lookbacks are scaled by four in validation-v2.ts, funding is 0, and
 * funding-carry variants are excluded.
 */
export async function loadValidationMarket(days = 730): Promise<MarketSeries[]> {
  const end = Date.now()
  const start = end - days * 86_400_000
  const chunk = 180 * 86_400_000
  const series: MarketSeries[] = []

  for (const coin of TOURNAMENT_COINS) {
    const byTime = new Map<number, MarketBar>()
    for (let from = start; from < end; from += chunk) {
      const to = Math.min(from + chunk - 1, end)
      const candles = await withRetry(() => client.candlesRange(coin, "4h", from, to), 3)
      for (const candle of candles) {
        byTime.set(candle.t, {
          t: candle.t,
          o: candle.o,
          h: candle.h,
          l: candle.l,
          c: candle.c,
          v: candle.v,
          funding: 0,
        })
      }
    }
    const bars = [...byTime.values()].sort((a, b) => a.t - b.t)
    if (bars.length < 3_000) {
      throw new Error(`${coin}: not enough validation candles (${bars.length})`)
    }
    series.push({ coin, bars })
  }

  return series
}
