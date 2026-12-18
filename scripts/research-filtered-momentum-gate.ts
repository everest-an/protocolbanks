/**
 * Strict walk-forward on Gate.io USDT perpetuals (same protocol shape as
 * validation-v2 and exact-1h) for momentum with RSI/MACD/volume/ATR filters.
 *
 * Research only; no live execution.
 */
import { loadGateValidationMarket, type MarketSeries } from "../lib/strategies/market-data"
import { backtestBars, type StrategyFamily, type StrategyParams } from "../lib/strategies/backtest"

const COINS = ["BTC", "ETH", "SOL"] as const
const DAY_MS = 86_400_000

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
    name: "mom-filter-rsi-0.6",
    family: "indicator",
    params: { lookback: 24, entry: 0.6, exit: 0.2, fundingWeight: 0.4, takeProfitPct: 0.03, stopLossPct: 0.02, indicatorMode: "momentum_filtered", rsiPeriod: 6, rsiOversold: 30, rsiOverbought: 70 },
  },
  {
    name: "mom-filter-rsi-0.8",
    family: "indicator",
    params: { lookback: 24, entry: 0.8, exit: 0.3, fundingWeight: 0.4, takeProfitPct: 0.03, stopLossPct: 0.02, indicatorMode: "momentum_filtered", rsiPeriod: 6, rsiOversold: 30, rsiOverbought: 70 },
  },
  {
    name: "mom-filter-rsi-macd-0.6",
    family: "indicator",
    params: { lookback: 24, entry: 0.6, exit: 0.2, fundingWeight: 0.4, takeProfitPct: 0.03, stopLossPct: 0.02, indicatorMode: "momentum_filtered", rsiPeriod: 6, rsiOversold: 30, rsiOverbought: 70, requireMacd: true },
  },
  {
    name: "mom-filter-rsi-0.6-trend",
    family: "indicator",
    params: { lookback: 24, entry: 0.6, exit: 0.2, fundingWeight: 0.4, takeProfitPct: 0.03, stopLossPct: 0.02, indicatorMode: "momentum_filtered", rsiPeriod: 6, rsiOversold: 30, rsiOverbought: 70, useTrendFilter: true, emaFast: 20, emaSlow: 100 },
  },
  {
    name: "mom-filter-rsi-0.6-trend-va",
    family: "indicator",
    params: { lookback: 24, entry: 0.6, exit: 0.2, fundingWeight: 0.4, takeProfitPct: 0.03, stopLossPct: 0.02, indicatorMode: "momentum_filtered", rsiPeriod: 6, rsiOversold: 30, rsiOverbought: 70, useTrendFilter: true, emaFast: 20, emaSlow: 100, volumePeriod: 20, volumeMinZ: -1, atrPeriod: 14, atrMaxPct: 5 },
  },
  {
    name: "mom-filter-rsi-0.8-trend-cd",
    family: "indicator",
    params: { lookback: 24, entry: 0.8, exit: 0.3, fundingWeight: 0.4, takeProfitPct: 0.03, stopLossPct: 0.02, indicatorMode: "momentum_filtered", rsiPeriod: 6, rsiOversold: 30, rsiOverbought: 70, useTrendFilter: true, emaFast: 20, emaSlow: 100, cooldownBars: 24 },
  },
]

interface Metrics {
  returnPct: number
  maxDrawdownPct: number
  sharpe: number
  trades: number
  winRate: number
}

function avg(metrics: Metrics[]): Metrics {
  const n = metrics.length || 1
  return {
    returnPct: metrics.reduce((s, m) => s + m.returnPct, 0) / n,
    maxDrawdownPct: metrics.reduce((s, m) => s + m.maxDrawdownPct, 0) / n,
    sharpe: metrics.reduce((s, m) => s + m.sharpe, 0) / n,
    trades: metrics.reduce((s, m) => s + m.trades, 0),
    winRate: metrics.reduce((s, m) => s + m.winRate, 0) / n,
  }
}

function evalWindow(market: MarketSeries[], variant: Variant, startMs: number, endMs: number, warmupMs: number): Metrics {
  const results = market.map((series) => {
    const bars = series.bars.filter((bar) => bar.t >= startMs - warmupMs && bar.t < endMs)
    let warmupBars = bars.findIndex((bar) => bar.t >= startMs)
    if (warmupBars < 0) warmupBars = 0
    const result = backtestBars(bars, variant.family, variant.params, {
      warmupBars,
      metricsStartIndex: warmupBars,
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

function round(v: number, d = 2): number {
  const f = 10 ** d
  return Math.round(v * f) / f
}

interface Protocol {
  label: string
  days: number
  interval: "1h" | "2h"
  warmupDays: number
  trainDays: number
  testDays: number
  stepDays: number
}

const PROTOCOLS: Protocol[] = [
  { label: "730d 2h", days: 730, interval: "2h", warmupDays: 180, trainDays: 90, testDays: 30, stepDays: 30 },
  { label: "400d 1h", days: 400, interval: "1h", warmupDays: 60, trainDays: 60, testDays: 30, stepDays: 30 },
]

async function main() {
  for (const protocol of PROTOCOLS) {
    console.log(`\n################ ${protocol.label} ################`)
    const market = await loadGateValidationMarket(protocol.days, protocol.interval)
    const start = Math.max(...market.map((s) => s.bars[0].t))
    const end = Math.min(...market.map((s) => s.bars[s.bars.length - 1].t))
    console.log("bars per coin:", market.map((s) => s.bars.length).join("/"), new Date(start).toISOString().slice(0, 10), "->", new Date(end).toISOString().slice(0, 10))
    const fullStart = start + protocol.warmupDays * DAY_MS
    const fullWarmup = protocol.warmupDays * DAY_MS

    console.log("Full sample:")
    for (const variant of VARIANTS) {
      const m = evalWindow(market, variant, fullStart, end, fullWarmup)
      console.log(
        `${variant.name.padEnd(28)} ret=${round(m.returnPct).toString().padStart(8)}% dd=${round(m.maxDrawdownPct).toString().padStart(6)}% sh=${round(m.sharpe).toString().padStart(6)} trades=${String(m.trades).padStart(4)}`,
      )
    }

    const folds: Array<{ testStart: number; picked: string; test: Metrics }> = []
    let cursor = fullStart
    while (cursor + (protocol.trainDays + protocol.testDays) * DAY_MS <= end) {
      const trainStart = cursor
      const trainEnd = cursor + protocol.trainDays * DAY_MS
      const testStart = trainEnd
      const testEnd = testStart + protocol.testDays * DAY_MS
      let best: { variant: Variant; score: number } | null = null
      for (const variant of VARIANTS) {
        const tr = evalWindow(market, variant, trainStart, trainEnd, fullWarmup)
        const score = tr.sharpe * 0.8 + tr.returnPct / 10 - tr.maxDrawdownPct / 20
        if (!best || score > best.score) best = { variant, score }
      }
      if (!best) break
      const te = evalWindow(market, best.variant, testStart, testEnd, fullWarmup)
      folds.push({ testStart, picked: best.variant.name, test: te })
      cursor += protocol.stepDays * DAY_MS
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
      console.log(
        `test ${new Date(f.testStart).toISOString().slice(0, 10)} picked ${f.picked.padEnd(28)} ret=${round(f.test.returnPct).toString().padStart(7)}% dd=${round(f.test.maxDrawdownPct).toString().padStart(5)}% sh=${round(f.test.sharpe).toString().padStart(6)}`,
      )
    }
    console.log("OOS aggregate:", {
      totalReturnPct: round(eq - 100),
      maxDrawdownPct: round(worst),
      positiveFolds: `${positive}/${folds.length}`,
      selections: Object.fromEntries([...counts.entries()].sort((a, b) => b[1] - a[1])),
    })
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
