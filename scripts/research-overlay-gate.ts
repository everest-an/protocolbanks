/** Check vol-target overlay on Gate 730d 2h + 400d 1h with strict walk-forward. */
import { loadGateValidationMarket, type MarketSeries } from "../lib/strategies/market-data"
import { backtestBars, type BacktestOptions, type StrategyParams } from "../lib/strategies/backtest"

const DAY_MS = 86_400_000
const BASE: StrategyParams = {
  lookback: 24, entry: 0.6, exit: 0.2, fundingWeight: 0.4,
  takeProfitPct: 0.03, stopLossPct: 0.02,
  indicatorMode: "momentum_filtered", rsiPeriod: 6, rsiOversold: 30, rsiOverbought: 70,
  useTrendFilter: true, emaFast: 20, emaSlow: 100,
}

const VARIANTS: Array<{ name: string; params: StrategyParams; options: BacktestOptions }> = [
  { name: "base", params: BASE, options: {} },
  { name: "vol30", params: BASE, options: { volTargetPct: 30 } },
  { name: "vol40", params: BASE, options: { volTargetPct: 40 } },
  { name: "vol40+dd10", params: BASE, options: { volTargetPct: 40, drawdownThrottlePct: 10, drawdownThrottleScale: 0.5 } },
]

const PROTOCOLS = [
  { label: "730d 2h", days: 730, interval: "2h" as const, warmup: 180, train: 90, test: 30, step: 30 },
  { label: "400d 1h", days: 400, interval: "1h" as const, warmup: 60, train: 60, test: 30, step: 30 },
]

function avg(rows: Array<{ returnPct: number; maxDrawdownPct: number; sharpe: number; trades: number }>) {
  const n = rows.length || 1
  return {
    returnPct: rows.reduce((s, r) => s + r.returnPct, 0) / n,
    maxDrawdownPct: rows.reduce((s, r) => s + r.maxDrawdownPct, 0) / n,
    sharpe: rows.reduce((s, r) => s + r.sharpe, 0) / n,
    trades: rows.reduce((s, r) => s + r.trades, 0),
  }
}

function evalWindow(market: MarketSeries[], v: (typeof VARIANTS)[number], startMs: number, endMs: number, warmupMs: number) {
  return avg(
    market.map((s) => {
      const bars = s.bars.filter((b) => b.t >= startMs - warmupMs && b.t < endMs)
      let warmupBars = bars.findIndex((b) => b.t >= startMs)
      if (warmupBars < 0) warmupBars = 0
      const r = backtestBars(bars, "indicator", v.params, {
        ...v.options,
        warmupBars,
        metricsStartIndex: warmupBars,
      })
      return { returnPct: r.returnPct, maxDrawdownPct: r.maxDrawdownPct, sharpe: r.sharpe, trades: r.trades }
    }),
  )
}

const r2 = (x: number) => Math.round(x * 100) / 100

async function main() {
  for (const p of PROTOCOLS) {
    console.log(`\n### ${p.label} ###`)
    const market = await loadGateValidationMarket(p.days, p.interval)
    const start = Math.max(...market.map((s) => s.bars[0].t))
    const end = Math.min(...market.map((s) => s.bars[s.bars.length - 1].t))
    const warmupMs = p.warmup * DAY_MS
    const fullStart = start + warmupMs
    console.log("Full sample:")
    for (const v of VARIANTS) {
      const m = evalWindow(market, v, fullStart, end, warmupMs)
      console.log(`  ${v.name.padEnd(10)} ret=${r2(m.returnPct)}% dd=${r2(m.maxDrawdownPct)}% sh=${r2(m.sharpe)} trades=${m.trades}`)
    }
    const folds: Array<{ picked: string; test: ReturnType<typeof evalWindow> }> = []
    let cursor = fullStart
    while (cursor + (p.train + p.test) * DAY_MS <= end) {
      const trainEnd = cursor + p.train * DAY_MS
      const testEnd = trainEnd + p.test * DAY_MS
      let best: { v: (typeof VARIANTS)[number]; score: number } | null = null
      for (const v of VARIANTS) {
        const tr = evalWindow(market, v, cursor, trainEnd, warmupMs)
        const score = tr.sharpe * 0.8 + tr.returnPct / 10 - tr.maxDrawdownPct / 20
        if (!best || score > best.score) best = { v, score }
      }
      if (!best) break
      folds.push({ picked: best.v.name, test: evalWindow(market, best.v, trainEnd, testEnd, warmupMs) })
      cursor += p.step * DAY_MS
    }
    let eq = 100, peak = 100, worst = 0, pos = 0
    const counts: Record<string, number> = {}
    for (const f of folds) {
      eq *= 1 + f.test.returnPct / 100
      peak = Math.max(peak, eq)
      worst = Math.max(worst, ((peak - eq) / peak) * 100)
      if (f.test.returnPct > 0) pos += 1
      counts[f.picked] = (counts[f.picked] ?? 0) + 1
    }
    console.log("Walk-forward OOS:", { returnPct: r2(eq - 100), maxDD: r2(worst), positive: `${pos}/${folds.length}`, picks: counts })
  }
}
main().catch((e) => { console.error(e); process.exit(1) })
