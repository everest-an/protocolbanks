/**
 * Proper indicator walk-forward using the real backtestBars engine.
 *
 * Data: Hyperliquid BTC/ETH/SOL 1h candles + hourly funding, 180 days.
 * Folds: 30d warmup, train 30d / test 15d / step 15d.
 * Research only; no live execution.
 */
import { loadMarketSeries, type MarketSeries } from "../lib/strategies/market-data"
import { backtestBars, type StrategyFamily, type StrategyParams } from "../lib/strategies/backtest"

const COINS = ["BTC", "ETH", "SOL"] as const
const DAY_MS = 86_400_000
const HOUR_MS = 3_600_000
const LOOKBACK_DAYS = 180
const WARMUP_DAYS = 30
const TRAIN_DAYS = 30
const TEST_DAYS = 15
const STEP_DAYS = 15

interface Variant {
  name: string
  family: StrategyFamily
  params: StrategyParams
}

const VARIANTS: Variant[] = [
  {
    name: "rules-momentum",
    family: "momentum",
    params: { lookback: 24, entry: 0.8, exit: 0.2, fundingWeight: 0, takeProfitPct: 0.03, stopLossPct: 0.02 },
  },
  {
    name: "momentum+funding",
    family: "momentum",
    params: { lookback: 24, entry: 0.45, exit: 0.2, fundingWeight: 0.4, takeProfitPct: 0.03, stopLossPct: 0.02 },
  },
  {
    name: "rules-mean-reversion",
    family: "mean_reversion",
    params: { lookback: 24, entry: 1.5, exit: 0.3, takeProfitPct: 0.03, stopLossPct: 0.02 },
  },
  {
    name: "rsi6-reversion",
    family: "indicator",
    params: { lookback: 24, entry: 0, exit: 0, takeProfitPct: 0.03, stopLossPct: 0.02, indicatorMode: "rsi_reversion", rsiPeriod: 6, rsiOversold: 30, rsiOverbought: 70, rsiExit: 50 },
  },
  {
    name: "rsi12-reversion",
    family: "indicator",
    params: { lookback: 24, entry: 0, exit: 0, takeProfitPct: 0.03, stopLossPct: 0.02, indicatorMode: "rsi_reversion", rsiPeriod: 12, rsiOversold: 30, rsiOverbought: 70, rsiExit: 50 },
  },
  {
    name: "macd-trend",
    family: "indicator",
    params: { lookback: 24, entry: 0, exit: 0, takeProfitPct: 0.03, stopLossPct: 0.02, indicatorMode: "macd_trend", macdFast: 12, macdSlow: 26, macdSignal: 9 },
  },
  {
    name: "ema20-50-trend",
    family: "indicator",
    params: { lookback: 24, entry: 0.002, exit: 0, takeProfitPct: 0.03, stopLossPct: 0.02, indicatorMode: "ema_trend", emaFast: 20, emaSlow: 50 },
  },
  {
    name: "rsi6-macd-combo",
    family: "indicator",
    params: { lookback: 24, entry: 0, exit: 0, takeProfitPct: 0.03, stopLossPct: 0.02, indicatorMode: "rsi_macd_combo", rsiPeriod: 6, rsiOversold: 45, rsiOverbought: 55, rsiExit: 50, macdFast: 12, macdSlow: 26, macdSignal: 9 },
  },
  {
    name: "rsi6-macd-vol-atr",
    family: "indicator",
    params: { lookback: 24, entry: 0, exit: 0, takeProfitPct: 0.03, stopLossPct: 0.02, indicatorMode: "rsi_macd_combo", rsiPeriod: 6, rsiOversold: 45, rsiOverbought: 55, rsiExit: 50, macdFast: 12, macdSlow: 26, macdSignal: 9, volumePeriod: 20, volumeMinZ: -1, atrPeriod: 14, atrMaxPct: 5 },
  },
]

interface AggregateMetrics {
  returnPct: number
  maxDrawdownPct: number
  sharpe: number
  trades: number
  winRate: number
}

function avg(metrics: AggregateMetrics[]): AggregateMetrics {
  const n = metrics.length || 1
  return {
    returnPct: metrics.reduce((s, m) => s + m.returnPct, 0) / n,
    maxDrawdownPct: metrics.reduce((s, m) => s + m.maxDrawdownPct, 0) / n,
    sharpe: metrics.reduce((s, m) => s + m.sharpe, 0) / n,
    trades: metrics.reduce((s, m) => s + m.trades, 0),
    winRate: metrics.reduce((s, m) => s + m.winRate, 0) / n,
  }
}

function sliceSeries(series: MarketSeries[], startMs: number, endMs: number, warmupMs: number): Array<{ coin: MarketSeries["coin"]; bars: MarketSeries["bars"]; warmupBars: number }> {
  return series.map((s) => {
    const bars = s.bars.filter((bar) => bar.t >= startMs - warmupMs && bar.t < endMs)
    const warmupBars = bars.findIndex((bar) => bar.t >= startMs)
    return { coin: s.coin, bars, warmupBars: warmupBars < 0 ? 0 : warmupBars }
  })
}

function evalWindow(series: MarketSeries[], variant: Variant, startMs: number, endMs: number): AggregateMetrics {
  const slices = sliceSeries(series, startMs, endMs, WARMUP_DAYS * DAY_MS)
  const results = slices.map((s) => {
    const result = backtestBars(s.bars, variant.family, variant.params, {
      warmupBars: s.warmupBars,
      metricsStartIndex: s.warmupBars,
    })
    return {
      returnPct: result.returnPct,
      maxDrawdownPct: result.maxDrawdownPct,
      sharpe: result.sharpe,
      trades: result.trades,
      winRate: result.winRate,
    }
  })
  return avg(results)
}

function round(value: number, digits = 2): number {
  const f = 10 ** digits
  return Math.round(value * f) / f
}

function printMetrics(label: string, m: AggregateMetrics) {
  console.log(
    `${label.padEnd(28)} ret=${round(m.returnPct).toString().padStart(8)}% dd=${round(m.maxDrawdownPct).toString().padStart(6)}% sharpe=${round(m.sharpe).toString().padStart(6)} trades=${String(m.trades).padStart(4)} win=${round(m.winRate, 1)}%`,
  )
}

async function main() {
  const series: MarketSeries[] = []
  for (const coin of COINS) {
    const s = await loadMarketSeries(coin, LOOKBACK_DAYS)
    series.push(s)
    console.log(`${coin}: ${s.bars.length} 1h bars, ${new Date(s.bars[0].t).toISOString()} -> ${new Date(s.bars[s.bars.length - 1].t).toISOString()}`)
  }
  const start = Math.max(...series.map((s) => s.bars[0].t))
  const end = Math.min(...series.map((s) => s.bars[s.bars.length - 1].t))

  console.log("\n=== Full-sample Hyperliquid 1h (post 30d warmup) ===")
  const fullStart = start + WARMUP_DAYS * DAY_MS
  for (const variant of VARIANTS) {
    const m = evalWindow(series, variant, fullStart, end)
    printMetrics(variant.name, m)
  }

  console.log("\n=== Walk-forward (train 30d / test 15d / step 15d) ===")
  const folds: Array<{
    trainStart: number
    testStart: number
    testEnd: number
    picked: string
    train: AggregateMetrics
    test: AggregateMetrics
  }> = []
  let cursor = fullStart
  while (cursor + (TRAIN_DAYS + TEST_DAYS) * DAY_MS <= end) {
    const trainStart = cursor
    const trainEnd = cursor + TRAIN_DAYS * DAY_MS
    const testStart = trainEnd
    const testEnd = testStart + TEST_DAYS * DAY_MS
    let best: { variant: Variant; train: AggregateMetrics; score: number } | null = null
    for (const variant of VARIANTS) {
      const train = evalWindow(series, variant, trainStart, trainEnd)
      const score = train.sharpe * 0.8 + train.returnPct / 10 - train.maxDrawdownPct / 20
      if (!best || score > best.score) best = { variant, train, score }
    }
    if (!best) break
    const test = evalWindow(series, best.variant, testStart, testEnd)
    folds.push({ trainStart, testStart, testEnd, picked: best.variant.name, train: best.train, test })
    cursor += STEP_DAYS * DAY_MS
  }

  for (const f of folds) {
    console.log(
      `test ${new Date(f.testStart).toISOString().slice(0, 10)}..${new Date(f.testEnd - 1).toISOString().slice(0, 10)} picked ${f.picked.padEnd(24)} trainRet=${round(f.train.returnPct)}% testRet=${round(f.test.returnPct)}% testDD=${round(f.test.maxDrawdownPct)}% testSharpe=${round(f.test.sharpe)}`,
    )
  }

  let eq = 100
  let peak = 100
  let worst = 0
  let positive = 0
  const counts = new Map<string, number>()
  for (const f of folds) {
    eq *= 1 + f.test.returnPct / 100
    peak = Math.max(peak, eq)
    worst = Math.max(worst, ((peak - eq) / peak) * 100)
    if (f.test.returnPct > 0) positive += 1
    counts.set(f.picked, (counts.get(f.picked) ?? 0) + 1)
  }
  console.log("\nOOS aggregate:")
  console.log({
    totalReturnPct: round(eq - 100),
    maxDrawdownPct: round(worst),
    positiveFolds: `${positive}/${folds.length}`,
    selections: Object.fromEntries([...counts.entries()].sort((a, b) => b[1] - a[1])),
  })
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
