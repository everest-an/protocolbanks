import {
  backtestCrossSectional,
  buildStrategyVariants,
  type AggregateMetrics,
  type StrategyFamily,
  type StrategyVariant,
} from "../lib/strategies/backtest"
import { loadMarketSeries, type MarketSeries } from "../lib/strategies/market-data"

const DAY_MS = 86_400_000
const DAYS = 180
const WARMUP_DAYS = 30
const TRAIN_DAYS = 30
const TEST_DAYS = 15
const STEP_DAYS = 15
const COINS = ["BTC", "ETH", "SOL"] as const

function sliceBars(market: MarketSeries[], start: number, end: number): MarketSeries[] {
  return market.map((coin) => ({
    coin: coin.coin,
    bars: coin.bars.filter((bar) => bar.t >= start && bar.t < end),
  }))
}

function trainScore(metrics: AggregateMetrics): number {
  return metrics.sharpe * 0.8 + metrics.returnPct / 10 - metrics.maxDrawdownPct / 20
}

function foldAggregate(returns: number[]): {
  totalReturnPct: number
  maxDrawdownPct: number
  sharpe: number
} {
  if (returns.length === 0) return { totalReturnPct: 0, maxDrawdownPct: 0, sharpe: 0 }
  let equity = 100
  let peak = 100
  let worst = 0
  for (const value of returns) {
    equity *= 1 + value / 100
    peak = Math.max(peak, equity)
    worst = Math.max(worst, ((peak - equity) / peak) * 100)
  }
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length
  const variance = returns.reduce((a, b) => a + (b - mean) ** 2, 0) / returns.length
  const std = Math.sqrt(variance)
  return {
    totalReturnPct: Math.round((equity - 100) * 100) / 100,
    maxDrawdownPct: Math.round(worst * 100) / 100,
    sharpe: std > 0 ? Math.round((mean / std) * Math.sqrt(24) * 1000) / 1000 : 0,
  }
}

function runFamily(family: StrategyFamily, variants: StrategyVariant[], market: MarketSeries[]) {
  const start = market[0].bars[0].t
  const end = market[0].bars[market[0].bars.length - 1].t
  const folds: Array<{ returnPct: number; trades: number; selected: string }> = []

  for (
    let offset = WARMUP_DAYS * DAY_MS;
    offset + (TRAIN_DAYS + TEST_DAYS) * DAY_MS <= DAYS * DAY_MS;
    offset += STEP_DAYS * DAY_MS
  ) {
    const trainStart = start + offset
    const trainEnd = trainStart + TRAIN_DAYS * DAY_MS
    const testEnd = Math.min(trainEnd + TEST_DAYS * DAY_MS, end)
    if (testEnd <= trainEnd) break
    const trainMarket = sliceBars(market, trainStart, trainEnd)
    const testMarket = sliceBars(market, trainEnd, testEnd)
    if (trainMarket.some((coin) => coin.bars.length < 500)) continue
    if (testMarket.some((coin) => coin.bars.length < 300)) continue

    let best: { variant: StrategyVariant; score: number } | null = null
    for (const variant of variants) {
      const score = trainScore(backtestCrossSectional(trainMarket, variant.params))
      if (!best || score > best.score) best = { variant, score }
    }
    if (!best) continue
    const selected = best
    const test = backtestCrossSectional(testMarket, selected.variant.params)
    folds.push({
      returnPct: test.returnPct,
      trades: test.trades,
      selected: selected.variant.label,
    })
  }

  const returns = folds.map((fold) => fold.returnPct)
  const aggregate = foldAggregate(returns)
  const selectedCounts: Record<string, number> = {}
  for (const fold of folds) {
    selectedCounts[fold.selected] = (selectedCounts[fold.selected] ?? 0) + 1
  }

  return {
    family,
    folds: folds.length,
    positiveFolds: returns.filter((value) => value > 0).length,
    trades: folds.reduce((sum, fold) => sum + fold.trades, 0),
    ...aggregate,
    selectedCounts,
  }
}

async function main() {
  const market: MarketSeries[] = []
  for (const coin of COINS) {
    market.push(await loadMarketSeries(coin, DAYS))
  }
  const variants = buildStrategyVariants()
  const families: StrategyFamily[] = [
    "cross_sectional_momentum",
    "cross_sectional_mean_reversion",
  ]

  console.log(
    JSON.stringify(
      {
        venue: "hyperliquid",
        resolution: "1h",
        days: DAYS,
        bars: market.map((coin) => ({ coin: coin.coin, bars: coin.bars.length })),
        results: families.map((family) =>
          runFamily(
            family,
            variants.filter((variant) => variant.family === family),
            market,
          ),
        ),
      },
      null,
      2,
    ),
  )
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
