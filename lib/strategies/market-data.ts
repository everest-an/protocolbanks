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
  /** Optional positioning/venue stats used by liquidation-fade research. */
  longLiqUsd?: number
  shortLiqUsd?: number
  openInterestUsd?: number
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

const GATE_CONTRACTS: Record<string, string> = {
  BTC: "BTC_USDT",
  ETH: "ETH_USDT",
  SOL: "SOL_USDT",
}

interface GateCandle {
  t: number // seconds
  o: string
  h: string
  l: string
  c: string
  v: number
}

async function gateChunk(
  contract: string,
  from: number,
  to: number,
  interval: "1h" | "2h",
): Promise<GateCandle[]> {
  const url = `https://api.gateio.ws/api/v4/futures/usdt/candlesticks?contract=${encodeURIComponent(
    contract,
  )}&interval=${interval}&from=${from}&to=${to}`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 30_000)
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { "user-agent": "protocolbanks-strategy-lab" },
      cache: "no-store",
    })
    if (!response.ok) {
      const detail = await response.text().catch(() => "")
      throw new Error(`Gate ${response.status}: ${detail.slice(0, 200)}`)
    }
    const body = (await response.json()) as GateCandle[]
    return Array.isArray(body) ? body : []
  } finally {
    clearTimeout(timer)
  }
}

/**
 * 2h validation data from Gate.io USDT perpetuals. Gate caps history at 10,000
 * recent points: 2h bars cover 833 days, while 1h would cover only 416 days.
 * Ranges are paginated at 2,000 bars and deduped. This is a cross-venue 2h
 * proxy; funding is 0 and funding-carry variants are excluded.
 */
export async function loadGateValidationMarket(
  days = 730,
  interval: "1h" | "2h" = "2h",
): Promise<MarketSeries[]> {
  const end = Math.floor(Date.now() / 1000)
  const start = end - days * 86_400
  const chunkSeconds = 2_000 * (interval === "1h" ? 3_600 : 2 * 3_600)
  const series: MarketSeries[] = []

  for (const coin of TOURNAMENT_COINS) {
    const contract = GATE_CONTRACTS[coin]
    const byTime = new Map<number, MarketBar>()
    for (let from = start; from < end; from += chunkSeconds) {
      const to = Math.min(from + chunkSeconds - 1, end)
      const candles = await withRetry(() => gateChunk(contract, from, to, interval), 3)
      for (const candle of candles) {
        const t = Number(candle.t) * 1_000
        byTime.set(t, {
          t,
          o: Number(candle.o),
          h: Number(candle.h),
          l: Number(candle.l),
          c: Number(candle.c),
          v: Number(candle.v),
          funding: 0,
        })
      }
    }
    const bars = [...byTime.values()].sort((a, b) => a.t - b.t)
    if (bars.length < 7_000) {
      throw new Error(`${coin}: not enough Gate ${interval} candles (${bars.length})`)
    }
    series.push({ coin, bars })
  }

  return series
}
