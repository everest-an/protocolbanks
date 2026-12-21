import { loadMarketSeries, type MarketSeries } from "../lib/strategies/market-data"
import { backtestBars, type StrategyParams, type BacktestOptions } from "../lib/strategies/backtest"

const COINS = ["BTC", "ETH", "SOL"] as const
const DAY_MS = 86_400_000

const STRATEGIES: Array<{ name: string; family: "indicator" | "momentum"; params: StrategyParams }> = [
  {
    name: "mom-filter-rsi-0.6-trend",
    family: "indicator",
    params: { lookback: 24, entry: 0.6, exit: 0.2, fundingWeight: 0.4, takeProfitPct: 0.03, stopLossPct: 0.02, indicatorMode: "momentum_filtered", rsiPeriod: 6, rsiOversold: 30, rsiOverbought: 70, useTrendFilter: true, emaFast: 20, emaSlow: 100 },
  },
  {
    name: "rules-momentum",
    family: "momentum",
    params: { lookback: 24, entry: 0.8, exit: 0.2, fundingWeight: 0, takeProfitPct: 0.03, stopLossPct: 0.02 },
  },
]

const SCENARIOS: Array<{ name: string; options: BacktestOptions }> = [
  { name: "base", options: {} },
  { name: "volTarget 30%", options: { volTargetPct: 30 } },
  { name: "volTarget 40%", options: { volTargetPct: 40 } },
  { name: "volTarget 50%", options: { volTargetPct: 50 } },
  { name: "ddThrottle 10% -> 0.5x", options: { drawdownThrottlePct: 10, drawdownThrottleScale: 0.5 } },
  { name: "volTarget 40% + ddThrottle 10%", options: { volTargetPct: 40, drawdownThrottlePct: 10, drawdownThrottleScale: 0.5 } },
]

async function main() {
  const series: MarketSeries[] = []
  for (const coin of COINS) series.push(await loadMarketSeries(coin, 180))
  const start = Math.max(...series.map((s) => s.bars[0].t)) + 30 * DAY_MS
  const end = Math.min(...series.map((s) => s.bars[s.bars.length - 1].t))
  for (const strategy of STRATEGIES) {
    console.log("\n" + strategy.name)
    for (const scenario of SCENARIOS) {
      const rows = series.map((s) => {
        const bars = s.bars.filter((b) => b.t >= start - 30 * DAY_MS && b.t < end)
        const warmup = bars.findIndex((b) => b.t >= start)
        return backtestBars(bars, strategy.family, strategy.params, {
          ...scenario.options,
          warmupBars: warmup,
          metricsStartIndex: warmup,
        })
      })
      const avg = (k: "returnPct" | "maxDrawdownPct" | "sharpe") => rows.reduce((s, r) => s + r[k], 0) / rows.length
      console.log(
        `  ${scenario.name.padEnd(32)} ret=${avg("returnPct").toFixed(2).padStart(7)}% dd=${avg("maxDrawdownPct").toFixed(2).padStart(6)}% sh=${avg("sharpe").toFixed(2).padStart(6)}`,
      )
    }
  }
}
main().catch((e) => { console.error(e); process.exit(1) })
