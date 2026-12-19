/**
 * Formal backtestBars walk-forward for liquidation-cascade fade.
 * Data: cached Gate BTC/ETH/SOL 1h candles + contract_stats (funding, OI,
 * long/short liquidations), ~171 days. Research only.
 */
import fs from "node:fs"
import path from "node:path"
import { backtestBars, type StrategyParams } from "../lib/strategies/backtest"
import type { MarketBar, MarketSeries } from "../lib/strategies/market-data"

const COINS = ["BTC", "ETH", "SOL"] as const
const DATA_FILE = process.env.LIQUIDATION_DATA ||
  path.resolve(process.cwd(), ".data/positioning-research/gate-positioning-178d.json")
const DAY_MS = 86_400_000
const WARMUP_DAYS = 14
const TRAIN_DAYS = 30
const TEST_DAYS = 15
const STEP_DAYS = 15

const VARIANTS: Array<{ name: string; params: StrategyParams }> = [
  { name: "liq-W168-th1.0", params: { lookback: 168, entry: 1.0, exit: 0.3, takeProfitPct: 0.05, stopLossPct: 0.03 } },
  { name: "liq-W168-th1.5", params: { lookback: 168, entry: 1.5, exit: 0.3, takeProfitPct: 0.05, stopLossPct: 0.03 } },
  { name: "liq-W168-th2.0", params: { lookback: 168, entry: 2.0, exit: 0.3, takeProfitPct: 0.05, stopLossPct: 0.03 } },
  { name: "liq-W336-th1.0", params: { lookback: 336, entry: 1.0, exit: 0.3, takeProfitPct: 0.05, stopLossPct: 0.03 } },
  { name: "liq-W336-th1.5", params: { lookback: 336, entry: 1.5, exit: 0.3, takeProfitPct: 0.05, stopLossPct: 0.03 } },
  { name: "liq-W336-th2.0", params: { lookback: 336, entry: 2.0, exit: 0.3, takeProfitPct: 0.05, stopLossPct: 0.03 } },
  { name: "liq-W168-th2.0-wide", params: { lookback: 168, entry: 2.0, exit: 0.3, takeProfitPct: 0.5, stopLossPct: 0.5 } },
  { name: "liq-W336-th2.0-wide", params: { lookback: 336, entry: 2.0, exit: 0.3, takeProfitPct: 0.5, stopLossPct: 0.5 } },
  { name: "liq-W336-th1.5-wide", params: { lookback: 336, entry: 1.5, exit: 0.3, takeProfitPct: 0.5, stopLossPct: 0.5 } },
  { name: "liq-W168-th2.0-exit0", params: { lookback: 168, entry: 2.0, exit: 0.0, takeProfitPct: 0.5, stopLossPct: 0.5 } },
  { name: "liq-W336-th2.0-exit0", params: { lookback: 336, entry: 2.0, exit: 0.0, takeProfitPct: 0.5, stopLossPct: 0.5 } },
  { name: "liq-W168-th1.5-exit0", params: { lookback: 168, entry: 1.5, exit: 0.0, takeProfitPct: 0.5, stopLossPct: 0.5 } },
  { name: "liq-W336-th1.5-exit0", params: { lookback: 336, entry: 1.5, exit: 0.0, takeProfitPct: 0.5, stopLossPct: 0.5 } },
  { name: "liq-W336-th1.0-exit0", params: { lookback: 336, entry: 1.0, exit: 0.0, takeProfitPct: 0.5, stopLossPct: 0.5 } },
]

interface Metrics {
  returnPct: number
  maxDrawdownPct: number
  sharpe: number
  trades: number
  winRate: number
}

function loadSeries(): MarketSeries[] {
  if (!fs.existsSync(DATA_FILE)) throw new Error(`Missing cached data: ${DATA_FILE}`)
  const raw = JSON.parse(fs.readFileSync(DATA_FILE, "utf8")) as {
    coins: Record<string, { candles: Array<Record<string, unknown>>; stats: Array<Record<string, unknown>> }>
  }
  return COINS.map((coin) => {
    const entry = raw.coins[coin]
    const statByHour = new Map<number, Record<string, unknown>>()
    for (const s of entry.stats) {
      statByHour.set(Math.round((Number(s.time) * 1000) / 3_600_000), s)
    }
    const bars: MarketBar[] = []
    for (const b of entry.candles) {
      const t = Number(b.t)
      const s = statByHour.get(Math.round(t / 3_600_000))
      if (!s) continue
      bars.push({
        t,
        o: Number(b.o),
        h: Number(b.h),
        l: Number(b.l),
        c: Number(b.c),
        v: Number(b.v),
        funding: Number(s.last_funding_rate) / 8,
        longLiqUsd: Number(s.long_liq_usd),
        shortLiqUsd: Number(s.short_liq_usd),
        openInterestUsd: Number(s.open_interest_usd),
      })
    }
    return { coin, bars }
  })
}

function avg(rows: Metrics[]): Metrics {
  const n = rows.length || 1
  return {
    returnPct: rows.reduce((s, r) => s + r.returnPct, 0) / n,
    maxDrawdownPct: rows.reduce((s, r) => s + r.maxDrawdownPct, 0) / n,
    sharpe: rows.reduce((s, r) => s + r.sharpe, 0) / n,
    trades: rows.reduce((s, r) => s + r.trades, 0),
    winRate: rows.reduce((s, r) => s + r.winRate, 0) / n,
  }
}

function evalWindow(series: MarketSeries[], variant: { params: StrategyParams }, startMs: number, endMs: number): Metrics {
  const warmupMs = WARMUP_DAYS * DAY_MS
  const rows = series.map((s) => {
    const bars = s.bars.filter((b) => b.t >= startMs - warmupMs && b.t < endMs)
    let warmupBars = bars.findIndex((b) => b.t >= startMs)
    if (warmupBars < 0) warmupBars = 0
    const r = backtestBars(bars, "liquidation_fade", variant.params, {
      warmupBars,
      metricsStartIndex: warmupBars,
    })
    return {
      returnPct: r.returnPct,
      maxDrawdownPct: r.maxDrawdownPct,
      sharpe: r.sharpe,
      trades: r.trades,
      winRate: r.winRate,
    }
  })
  return avg(rows)
}

function round(v: number, d = 2): number {
  const f = 10 ** d
  return Math.round(v * f) / f
}

function main() {
  const series = loadSeries()
  const start = Math.max(...series.map((s) => s.bars[0].t))
  const end = Math.min(...series.map((s) => s.bars[s.bars.length - 1].t))
  console.log("bars:", series.map((s) => s.bars.length).join("/"), new Date(start).toISOString().slice(0, 10), "->", new Date(end).toISOString().slice(0, 10))

  console.log("\nFull sample (post 14d warmup, proper backtestBars, TP 5% / SL 3%):")
  const fullStart = start + WARMUP_DAYS * DAY_MS
  for (const v of VARIANTS) {
    const m = evalWindow(series, v, fullStart, end)
    console.log(
      `${v.name.padEnd(18)} ret=${round(m.returnPct).toString().padStart(8)}% dd=${round(m.maxDrawdownPct).toString().padStart(6)}% sh=${round(m.sharpe).toString().padStart(6)} trades=${String(m.trades).padStart(4)} win=${round(m.winRate, 1)}%`,
    )
  }

  console.log("\nStrict walk-forward (train 30d / test 15d / step 15d):")
  const folds: Array<{ testStart: number; picked: string; test: Metrics }> = []
  let cursor = fullStart
  while (cursor + (TRAIN_DAYS + TEST_DAYS) * DAY_MS <= end) {
    const trainStart = cursor
    const trainEnd = cursor + TRAIN_DAYS * DAY_MS
    const testStart = trainEnd
    const testEnd = testStart + TEST_DAYS * DAY_MS
    let best: { variant: (typeof VARIANTS)[number]; score: number } | null = null
    for (const variant of VARIANTS) {
      const tr = evalWindow(series, variant, trainStart, trainEnd)
      const score = tr.sharpe * 0.8 + tr.returnPct / 10 - tr.maxDrawdownPct / 20
      if (!best || score > best.score) best = { variant, score }
    }
    if (!best) break
    const te = evalWindow(series, best.variant, testStart, testEnd)
    folds.push({ testStart, picked: best.variant.name, test: te })
    cursor += STEP_DAYS * DAY_MS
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
      `test ${new Date(f.testStart).toISOString().slice(0, 10)} picked ${f.picked.padEnd(18)} ret=${round(f.test.returnPct).toString().padStart(7)}% dd=${round(f.test.maxDrawdownPct).toString().padStart(5)}% sh=${round(f.test.sharpe).toString().padStart(6)}`,
    )
  }
  console.log("OOS aggregate:", {
    totalReturnPct: round(eq - 100),
    maxDrawdownPct: round(worst),
    positiveFolds: `${positive}/${folds.length}`,
    selections: Object.fromEntries([...counts.entries()].sort((a, b) => b[1] - a[1])),
  })
}

main()
