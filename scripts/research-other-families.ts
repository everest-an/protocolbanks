/** Quick proper-engine check of existing non-indicator families on Hyperliquid 1h (180d). */
import { loadMarketSeries, type MarketSeries } from "../lib/strategies/market-data"
import { backtestBars, type StrategyFamily, type StrategyParams } from "../lib/strategies/backtest"

const DAY_MS = 86_400_000
const COINS = ["BTC", "ETH", "SOL"] as const

const VARIANTS: Array<{ name: string; family: StrategyFamily; params: StrategyParams }> = [
  { name: "funding-carry-0.00002", family: "funding_carry", params: { lookback: 24, entry: 0.00002, exit: 0.00001, takeProfitPct: 0.02, stopLossPct: 0.02 } },
  { name: "funding-carry-0.00001", family: "funding_carry", params: { lookback: 24, entry: 0.00001, exit: 0.000005, takeProfitPct: 0.02, stopLossPct: 0.02 } },
  { name: "trend-24-0.002", family: "trend", params: { lookback: 24, entry: 0.002, exit: 0.001, takeProfitPct: 0.03, stopLossPct: 0.02 } },
  { name: "trend-24-0.005", family: "trend", params: { lookback: 24, entry: 0.005, exit: 0.001, takeProfitPct: 0.03, stopLossPct: 0.02 } },
  { name: "breakout-24", family: "breakout", params: { lookback: 24, entry: 0, exit: 0, takeProfitPct: 0.03, stopLossPct: 0.02 } },
  { name: "breakout-48", family: "breakout", params: { lookback: 48, entry: 0, exit: 0, takeProfitPct: 0.03, stopLossPct: 0.02 } },
]

async function main() {
  const series: MarketSeries[] = []
  for (const coin of COINS) series.push(await loadMarketSeries(coin, 180))
  const start = Math.max(...series.map((s) => s.bars[0].t)) + 30 * DAY_MS
  const end = Math.min(...series.map((s) => s.bars[s.bars.length - 1].t))
  for (const v of VARIANTS) {
    const rows = series.map((s) => {
      const bars = s.bars.filter((b) => b.t >= start - 30 * DAY_MS && b.t < end)
      const warmup = bars.findIndex((b) => b.t >= start)
      const r = backtestBars(bars, v.family, v.params, { warmupBars: warmup, metricsStartIndex: warmup })
      return r
    })
    const n = rows.length
    const avg = (key: "returnPct" | "maxDrawdownPct" | "sharpe") => rows.reduce((sum, r) => sum + r[key], 0) / n
    console.log(
      v.name.padEnd(24),
      `ret=${avg("returnPct").toFixed(2)}%`,
      `dd=${avg("maxDrawdownPct").toFixed(2)}%`,
      `sh=${avg("sharpe").toFixed(2)}`,
      `trades=${rows.reduce((sum, r) => sum + r.trades, 0)}`,
    )
  }
}
main().catch((e) => { console.error(e); process.exit(1) })
