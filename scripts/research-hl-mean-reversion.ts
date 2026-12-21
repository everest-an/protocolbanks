/**
 * Same-venue Hyperliquid 1h comparison:
 *   - rules-mean-reversion (competition seat params)
 *   - Momentum + Funding (curated representative params)
 *   - rules-momentum (competition baseline params)
 *
 * Run:
 *   node_modules/.bin/tsx scripts/research-hl-mean-reversion.ts
 */
import { loadMarketSeries } from "../lib/strategies/market-data"
import { backtestBars, type StrategyFamily, type StrategyParams } from "../lib/strategies/backtest"

const COINS = ["BTC", "ETH", "SOL"] as const
const WARMUP_BARS = 7 * 24
const FULL_DAYS = 180
const RECENT_DAYS = 30

interface StrategyDef {
  key: string
  label: string
  family: StrategyFamily
  params: StrategyParams
}

const STRATEGIES: StrategyDef[] = [
  {
    key: "rules-mean-reversion",
    label: "rules-mean-reversion (top seat)",
    family: "mean_reversion",
    params: {
      lookback: 24,
      entry: 1.5,
      exit: 0.3,
      takeProfitPct: 0.03,
      stopLossPct: 0.02,
    },
  },
  {
    key: "curated-momentum-funding",
    label: "Momentum + Funding (curated baseline)",
    family: "momentum",
    params: {
      lookback: 24,
      entry: 0.45,
      exit: 0.2,
      fundingWeight: 0.4,
      takeProfitPct: 0.03,
      stopLossPct: 0.02,
    },
  },
  {
    key: "rules-momentum",
    label: "rules-momentum (competition baseline)",
    family: "momentum",
    params: {
      lookback: 24,
      entry: 0.8,
      exit: 0.2,
      fundingWeight: 0,
      takeProfitPct: 0.03,
      stopLossPct: 0.02,
    },
  },
]

function sliceRecent(bars: { t: number; o: number; h: number; l: number; c: number; v: number; funding: number }[], days: number) {
  if (bars.length === 0) return bars
  const end = bars[bars.length - 1].t
  const start = end - days * 86_400_000 - WARMUP_BARS * 3_600_000
  return bars.filter((bar) => bar.t >= start)
}

async function main() {
  const series = new Map<string, Awaited<ReturnType<typeof loadMarketSeries>>>()
  for (const coin of COINS) {
    const data = await loadMarketSeries(coin, FULL_DAYS)
    series.set(coin, data)
    console.log(`${coin}: ${data.bars.length} 1h bars, ${new Date(data.bars[0].t).toISOString()} -> ${new Date(data.bars[data.bars.length - 1].t).toISOString()}`)
  }

  for (const period of ["full", "recent30d"] as const) {
    console.log(`\n=== Hyperliquid 1h same-venue backtest: ${period} ===`)
    const rows: Array<Record<string, unknown>> = []
    for (const strategy of STRATEGIES) {
      const coinMetrics: Array<{
        coin: string
        returnPct: number
        maxDrawdownPct: number
        sharpe: number
        trades: number
        winRate: number
        feesUsd: number
        fundingUsd: number
        buyHoldPct: number
      }> = []
      for (const coin of COINS) {
        const base = series.get(coin)!
        const bars = period === "full" ? base.bars : sliceRecent(base.bars, RECENT_DAYS)
        const result = backtestBars(bars, strategy.family, strategy.params, {
          warmupBars: WARMUP_BARS,
          metricsStartIndex: WARMUP_BARS,
        })
        coinMetrics.push({
          coin,
          returnPct: result.returnPct,
          maxDrawdownPct: result.maxDrawdownPct,
          sharpe: result.sharpe,
          trades: result.trades,
          winRate: result.winRate,
          feesUsd: result.feesUsd,
          fundingUsd: result.fundingUsd,
          buyHoldPct: result.buyHoldPct,
        })
      }
      const avg = (key: keyof (typeof coinMetrics)[number]) =>
        coinMetrics.reduce((sum, m) => sum + Number(m[key]), 0) / coinMetrics.length
      const row = {
        strategy: strategy.key,
        avgReturnPct: Number(avg("returnPct").toFixed(2)),
        avgMaxDD: Number(avg("maxDrawdownPct").toFixed(2)),
        avgSharpe: Number(avg("sharpe").toFixed(3)),
        totalTrades: coinMetrics.reduce((sum, m) => sum + m.trades, 0),
        avgWinRate: Number(avg("winRate").toFixed(1)),
        avgBuyHoldPct: Number(avg("buyHoldPct").toFixed(2)),
        coins: coinMetrics,
      }
      rows.push(row)
      console.log(`\n${strategy.label}`)
      console.log(
        `  avg: return ${row.avgReturnPct}% | maxDD ${row.avgMaxDD}% | sharpe ${row.avgSharpe} | trades ${row.totalTrades} | winRate ${row.avgWinRate}% | buyHold ${row.avgBuyHoldPct}%`,
      )
      for (const m of coinMetrics) {
        console.log(
          `  ${m.coin}: ret ${m.returnPct}% | dd ${m.maxDrawdownPct}% | sh ${m.sharpe} | trades ${m.trades} | win ${m.winRate}% | fees $${m.feesUsd} | funding $${m.fundingUsd} | buyHold ${m.buyHoldPct}%`,
        )
      }
    }
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
