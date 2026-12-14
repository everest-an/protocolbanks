import {
  aggregateResults,
  backtestBars,
  buildMeanReversionChopVariants,
  buildStrategyVariants,
  type AggregateMetrics,
  type StrategyVariant,
} from "../lib/strategies/backtest"
import { loadGateValidationMarket, type MarketSeries } from "../lib/strategies/market-data"

const DAY_MS = 86_400_000

interface Config {
  days: number
  interval: "1h" | "2h"
  warmupDays: number
  trainDays: number
  testDays: number
  stepDays: number
  minTrainBars: number
  minTestBars: number
}

const CONFIGS: Config[] = [
  {
    days: 730,
    interval: "2h",
    warmupDays: 180,
    trainDays: 90,
    testDays: 30,
    stepDays: 30,
    minTrainBars: 500,
    minTestBars: 150,
  },
  {
    days: 400,
    interval: "1h",
    warmupDays: 60,
    trainDays: 60,
    testDays: 30,
    stepDays: 30,
    minTrainBars: 300,
    minTestBars: 150,
  },
]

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
    sharpe: std > 0 ? Math.round((mean / std) * Math.sqrt(12) * 1000) / 1000 : 0,
  }
}

function adapt(variants: StrategyVariant[], interval: "1h" | "2h"): StrategyVariant[] {
  if (interval === "1h") return variants
  return variants.map((variant) => ({
    ...variant,
    params: {
      ...variant.params,
      lookback: Math.max(3, Math.round(variant.params.lookback / 2)),
      ...(variant.params.regimeLookback
        ? { regimeLookback: Math.max(3, Math.round(variant.params.regimeLookback / 2)) }
        : {}),
    },
    label: `${variant.label} · 2h`,
  }))
}

function metricsFor(
  variant: StrategyVariant,
  market: MarketSeries[],
  start: number,
  end: number,
): AggregateMetrics {
  // Use the same 30-day warmup for baseline and filtered variants so both can
  // trade from the first measured bar.
  const prefixMs = 30 * DAY_MS

  return aggregateResults(
    market.map((coin) => {
      const bars = coin.bars.filter(
        (bar) => bar.t >= start - prefixMs && bar.t < end,
      )
      const warmup = bars.findIndex((bar) => bar.t >= start)
      const warmupBars = warmup < 0 ? bars.length : warmup
      return backtestBars(bars, variant.family, variant.params, {
        warmupBars,
        metricsStartIndex: warmupBars,
      })
    }),
  )
}

function runSet(
  name: string,
  variants: StrategyVariant[],
  market: MarketSeries[],
  config: Config,
) {
  const start = market[0].bars[0].t
  const end = market[0].bars[market[0].bars.length - 1].t
  const folds: Array<{
    returnPct: number
    sharpe: number
    maxDrawdownPct: number
    trades: number
    selected: string
  }> = []

  for (
    let offset = config.warmupDays * DAY_MS;
    offset + (config.trainDays + config.testDays) * DAY_MS <= config.days * DAY_MS;
    offset += config.stepDays * DAY_MS
  ) {
    const trainStart = start + offset
    const trainEnd = trainStart + config.trainDays * DAY_MS
    const testEnd = Math.min(trainEnd + config.testDays * DAY_MS, end)
    if (testEnd <= trainEnd) break

    const trainMarket = sliceBars(market, trainStart, trainEnd)
    const testMarket = sliceBars(market, trainEnd, testEnd)
    if (trainMarket.some((coin) => coin.bars.length < config.minTrainBars)) continue
    if (testMarket.some((coin) => coin.bars.length < config.minTestBars)) continue

    let best: { variant: StrategyVariant; score: number } | null = null
    for (const variant of variants) {
      const train = metricsFor(variant, market, trainStart, trainEnd)
      const score = trainScore(train)
      if (!best || score > best.score) best = { variant, score }
    }
    if (!best) continue
    const selected = best

    const test = metricsFor(selected.variant, market, trainEnd, testEnd)
    folds.push({
      returnPct: test.returnPct,
      sharpe: test.sharpe,
      maxDrawdownPct: test.maxDrawdownPct,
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
    name,
    folds: folds.length,
    positiveFolds: returns.filter((value) => value > 0).length,
    trades: folds.reduce((sum, fold) => sum + fold.trades, 0),
    ...aggregate,
    selectedCounts,
  }
}

async function main() {
  for (const config of CONFIGS) {
    const market = await loadGateValidationMarket(config.days, config.interval)
    const baseline = adapt(
      buildStrategyVariants().filter((variant) => variant.family === "mean_reversion"),
      config.interval,
    )
    const filtered = adapt(buildMeanReversionChopVariants(), config.interval)
    const combined = [...baseline, ...filtered]

    console.log(
      JSON.stringify(
        {
          resolution: config.interval,
          days: config.days,
          results: [
            runSet("baseline", baseline, market, config),
            runSet("chop-filter", filtered, market, config),
            runSet("combined-selection", combined, market, config),
          ],
        },
        null,
        2,
      ),
    )
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
