/**
 * Daily paper-forward snapshot for engine-supported watchlist candidates.
 * Tracks forward performance from the first run date; never trades live.
 */
import fs from "node:fs"
import path from "node:path"
import { loadMarketSeries, type MarketSeries } from "../lib/strategies/market-data"
import { backtestBars, type BacktestOptions, type StrategyFamily, type StrategyParams } from "../lib/strategies/backtest"

const COINS = ["BTC", "ETH", "SOL"] as const
const DAY_MS = 86_400_000
const FORWARD_DIR = process.env.PAPER_FORWARD_DIR ||
  path.resolve(process.cwd(), ".data/paper-forward")
const STATE_FILE = path.join(FORWARD_DIR, "state.json")

const CANDIDATES: Array<{
  name: string
  family: StrategyFamily
  params: StrategyParams
  options?: BacktestOptions
}> = [
  {
    name: "mom-filter-rsi-0.6-trend",
    family: "indicator",
    params: { lookback: 24, entry: 0.6, exit: 0.2, fundingWeight: 0.4, takeProfitPct: 0.03, stopLossPct: 0.02, indicatorMode: "momentum_filtered", rsiPeriod: 6, rsiOversold: 30, rsiOverbought: 70, useTrendFilter: true, emaFast: 20, emaSlow: 100 },
  },
  {
    name: "mom-filter-rsi-0.6-trend-vol30",
    family: "indicator",
    params: { lookback: 24, entry: 0.6, exit: 0.2, fundingWeight: 0.4, takeProfitPct: 0.03, stopLossPct: 0.02, indicatorMode: "momentum_filtered", rsiPeriod: 6, rsiOversold: 30, rsiOverbought: 70, useTrendFilter: true, emaFast: 20, emaSlow: 100 },
    options: { volTargetPct: 30 },
  },
  {
    name: "mom-filter-rsi-0.6-trend-vol40",
    family: "indicator",
    params: { lookback: 24, entry: 0.6, exit: 0.2, fundingWeight: 0.4, takeProfitPct: 0.03, stopLossPct: 0.02, indicatorMode: "momentum_filtered", rsiPeriod: 6, rsiOversold: 30, rsiOverbought: 70, useTrendFilter: true, emaFast: 20, emaSlow: 100 },
    options: { volTargetPct: 40 },
  },
  {
    name: "mom-filter-rsi-0.6",
    family: "indicator",
    params: { lookback: 24, entry: 0.6, exit: 0.2, fundingWeight: 0.4, takeProfitPct: 0.03, stopLossPct: 0.02, indicatorMode: "momentum_filtered", rsiPeriod: 6, rsiOversold: 30, rsiOverbought: 70 },
  },
]

function ensureState(): { startDate: string } {
  fs.mkdirSync(FORWARD_DIR, { recursive: true })
  if (fs.existsSync(STATE_FILE)) return JSON.parse(fs.readFileSync(STATE_FILE, "utf8"))
  const startDate = new Date().toISOString().slice(0, 10)
  const state = { startDate }
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2))
  return state
}

function avg(rows: Array<{ returnPct: number; maxDrawdownPct: number; trades: number; feesUsd: number; fundingUsd: number }>) {
  const n = rows.length || 1
  return {
    returnPct: rows.reduce((s, r) => s + r.returnPct, 0) / n,
    maxDrawdownPct: rows.reduce((s, r) => s + r.maxDrawdownPct, 0) / n,
    trades: rows.reduce((s, r) => s + r.trades, 0),
    feesUsd: rows.reduce((s, r) => s + r.feesUsd, 0) / n,
    fundingUsd: rows.reduce((s, r) => s + r.fundingUsd, 0) / n,
  }
}

function evalCandidate(series: MarketSeries[], candidate: (typeof CANDIDATES)[number], startMs: number, endMs: number, stress: boolean) {
  const rows = series.map((s) => {
    const sliceStart = startMs - 30 * DAY_MS
    const bars = s.bars.filter((b) => b.t >= sliceStart && b.t < endMs)
    let warmupBars = bars.findIndex((b) => b.t >= startMs)
    if (warmupBars < 0) warmupBars = 0
    const r = backtestBars(bars, candidate.family, candidate.params, {
      ...candidate.options,
      warmupBars,
      metricsStartIndex: warmupBars,
      ...(stress ? { feeRate: 0.0009, slippageRate: 0.001 } : {}),
    })
    return { returnPct: r.returnPct, maxDrawdownPct: r.maxDrawdownPct, trades: r.trades, feesUsd: r.feesUsd, fundingUsd: r.fundingUsd }
  })
  return avg(rows)
}

async function main() {
  const state = ensureState()
  const nowDate = new Date().toISOString().slice(0, 10)
  const startMs = Date.parse(`${state.startDate}T00:00:00Z`)
  const endMs = Date.now()
  const elapsedDays = Math.max(0, Math.floor((endMs - startMs) / DAY_MS))
  const fetchDays = Math.min(730, Math.max(45, elapsedDays + 35))
  const series: MarketSeries[] = []
  for (const coin of COINS) series.push(await loadMarketSeries(coin, fetchDays))

  const snapshots = []
  for (const candidate of CANDIDATES) {
    const base = evalCandidate(series, candidate, startMs, endMs, false)
    const stress = evalCandidate(series, candidate, startMs, endMs, true)
    const snapshot = {
      date: nowDate,
      candidate: candidate.name,
      startDate: state.startDate,
      daysElapsed: elapsedDays,
      paperReturnPct: Number(base.returnPct.toFixed(2)),
      twoXCostReturnPct: Number(stress.returnPct.toFixed(2)),
      closedTrades: base.trades,
      maxDrawdownPct: Number(base.maxDrawdownPct.toFixed(2)),
      feesUsd: Number(base.feesUsd.toFixed(2)),
      fundingUsd: Number(base.fundingUsd.toFixed(2)),
      gates: {
        days30: elapsedDays >= 30,
        trades20: base.trades >= 20,
        positive: base.returnPct > 0,
        twoXCostPositive: stress.returnPct > 0,
        drawdown: base.maxDrawdownPct <= 15,
      },
    }
    snapshots.push(snapshot)
    const file = path.join(FORWARD_DIR, `${nowDate}-${candidate.name}.json`)
    fs.writeFileSync(file, JSON.stringify(snapshot, null, 2))
    console.log(
      `${candidate.name.padEnd(28)} day=${elapsedDays} ret=${snapshot.paperReturnPct}% 2x=${snapshot.twoXCostReturnPct}% trades=${snapshot.closedTrades} dd=${snapshot.maxDrawdownPct}% gates=${JSON.stringify(snapshot.gates)}`,
    )
  }
  fs.writeFileSync(path.join(FORWARD_DIR, `${nowDate}-summary.json`), JSON.stringify({ date: nowDate, startDate: state.startDate, snapshots }, null, 2))
}

main().catch((error) => { console.error(error); process.exit(1) })
