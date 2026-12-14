import { loadMarketSeries, type MarketSeries } from "../lib/strategies/market-data"

const DAY_MS = 86_400_000
const DAYS = 180
const WARMUP_DAYS = 30
const TRAIN_DAYS = 30
const TEST_DAYS = 15
const STEP_DAYS = 15
const INITIAL_EQUITY = 10_000
const FEE_RATE = 0.00045
const SLIPPAGE_RATE = 0.0005
const COINS = ["BTC", "ETH", "SOL"] as const
const PAIRS: Array<[string, string]> = [
  ["BTC", "ETH"],
  ["BTC", "SOL"],
  ["ETH", "SOL"],
]

interface PairVariant {
  lookback: number
  entry: number
  exit: number
  label: string
}

interface PairMetrics {
  returnPct: number
  maxDrawdownPct: number
  sharpe: number
  trades: number
  winRate: number
}

function round(value: number, digits = 2): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function stdev(values: number[]): number {
  if (values.length < 2) return 0
  const mean = values.reduce((a, b) => a + b, 0) / values.length
  return Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length)
}

function computeZ(a: number[], b: number[], lookback: number): Array<number | null> {
  const spread = a.map((value, index) => Math.log(value / Math.max(b[index], 1e-9)))
  const z: Array<number | null> = new Array(spread.length).fill(null)
  for (let index = lookback - 1; index < spread.length; index += 1) {
    const window = spread.slice(index - lookback + 1, index + 1)
    const mean = window.reduce((sum, value) => sum + value, 0) / window.length
    const sd = stdev(window)
    z[index] = sd > 0 ? (spread[index] - mean) / sd : 0
  }
  return z
}

function backtestPairWindow(
  a: MarketSeries,
  b: MarketSeries,
  z: Array<number | null>,
  start: number,
  end: number,
  variant: PairVariant,
): PairMetrics {
  const barsA = new Map(a.bars.map((bar) => [bar.t, bar]))
  const barsB = new Map(b.bars.map((bar) => [bar.t, bar]))
  const times = a.bars
    .map((bar) => bar.t)
    .filter((time) => barsB.has(time) && time >= start && time < end)
  if (times.length < 3) {
    return { returnPct: 0, maxDrawdownPct: 0, sharpe: 0, trades: 0, winRate: 0 }
  }

  let equity = INITIAL_EQUITY
  let peak = equity
  let worst = 0
  let pending: 1 | -1 | null = null
  let position:
    | {
        side: 1 | -1
        entryA: number
        entryB: number
        notional: number
        baseEquity: number
        entryFees: number
      }
    | null = null
  const tradeReturns: number[] = []
  const equityCurve: number[] = [equity]

  const closePosition = (exitA: number, exitB: number) => {
    if (!position) return
    const pnl =
      position.side *
      position.notional *
      ((exitA / position.entryA - 1) - (exitB / position.entryB - 1))
    const exitFees = 2 * position.notional * (FEE_RATE + SLIPPAGE_RATE)
    equity = position.baseEquity + pnl - exitFees
    tradeReturns.push(pnl - position.entryFees - exitFees)
    position = null
  }

  for (let index = 0; index < times.length; index += 1) {
    const time = times[index]
    const barA = barsA.get(time)!
    const barB = barsB.get(time)!

    if (!position && pending) {
      const entryA =
        pending === 1 ? barA.o * (1 + SLIPPAGE_RATE) : barA.o * (1 - SLIPPAGE_RATE)
      const entryB =
        pending === 1 ? barB.o * (1 - SLIPPAGE_RATE) : barB.o * (1 + SLIPPAGE_RATE)
      const notional = equity / 2
      const entryFees = 2 * notional * (FEE_RATE + SLIPPAGE_RATE)
      equity -= entryFees
      position = {
        side: pending,
        entryA,
        entryB,
        notional,
        baseEquity: equity,
        entryFees,
      }
      pending = null
    }

    if (position) {
      const pnl =
        position.side *
        position.notional *
        ((barA.c / position.entryA - 1) - (barB.c / position.entryB - 1))
      equity = position.baseEquity + pnl
      const currentZ = z[index]
      if (currentZ !== null && Math.abs(currentZ) <= variant.exit) {
        closePosition(barA.c, barB.c)
      }
    }

    peak = Math.max(peak, equity)
    worst = Math.max(worst, ((peak - equity) / peak) * 100)
    equityCurve.push(equity)

    if (!position) {
      const currentZ = z[index]
      if (currentZ !== null) {
        if (currentZ >= variant.entry) pending = -1
        else if (currentZ <= -variant.entry) pending = 1
      }
    }
  }

  if (position) {
    const lastA = barsA.get(times[times.length - 1])!
    const lastB = barsB.get(times[times.length - 1])!
    closePosition(lastA.c, lastB.c)
    equityCurve[equityCurve.length - 1] = equity
  }

  const returns: number[] = []
  for (let index = 1; index < equityCurve.length; index += 1) {
    if (equityCurve[index - 1] > 0) {
      returns.push(equityCurve[index] / equityCurve[index - 1] - 1)
    }
  }
  const mean = returns.length ? returns.reduce((a, b) => a + b, 0) / returns.length : 0
  const sd = stdev(returns)
  const wins = tradeReturns.filter((pnl) => pnl > 0).length

  return {
    returnPct: round((equity / INITIAL_EQUITY - 1) * 100),
    maxDrawdownPct: round(worst),
    sharpe: sd > 0 ? round((mean / sd) * Math.sqrt(24 * 365), 3) : 0,
    trades: tradeReturns.length,
    winRate: tradeReturns.length ? round((wins / tradeReturns.length) * 100, 1) : 0,
  }
}

function score(metrics: PairMetrics): number {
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
  const sd = stdev(returns)
  return {
    totalReturnPct: round(equity - 100),
    maxDrawdownPct: round(worst),
    sharpe: sd > 0 ? round((mean / sd) * Math.sqrt(365 / TEST_DAYS), 3) : 0,
  }
}

async function main() {
  const series = new Map<string, MarketSeries>()
  for (const coin of COINS) {
    series.set(coin, await loadMarketSeries(coin, DAYS))
  }
  const start = Math.min(...[...series.values()].map((item) => item.bars[0].t))
  const end = Math.max(
    ...[...series.values()].map((item) => item.bars[item.bars.length - 1].t),
  )

  const variants: PairVariant[] = []
  for (const lookback of [24, 48, 96]) {
    for (const entry of [1.0, 1.5, 2.0]) {
      variants.push({
        lookback,
        entry,
        exit: 0.3,
        label: `lookback ${lookback}h · entry ${entry}`,
      })
    }
  }

  const results = []
  for (const [coinA, coinB] of PAIRS) {
    const a = series.get(coinA)!
    const b = series.get(coinB)!
    if (
      a.bars.length !== b.bars.length ||
      a.bars.some((bar, index) => bar.t !== b.bars[index]?.t)
    ) {
      throw new Error(`${coinA}-${coinB}: bars are not aligned`)
    }
    const zByVariant = variants.map((variant) =>
      computeZ(
        a.bars.map((bar) => bar.c),
        b.bars.map((bar) => bar.c),
        variant.lookback,
      ),
    )

    const foldResults: Array<Array<{ train: PairMetrics; test: PairMetrics }>> = variants.map(
      () => [],
    )
    const folds: Array<{ start: number; end: number }> = []
    for (
      let offset = WARMUP_DAYS * DAY_MS;
      offset + (TRAIN_DAYS + TEST_DAYS) * DAY_MS <= DAYS * DAY_MS;
      offset += STEP_DAYS * DAY_MS
    ) {
      const trainStart = start + offset
      const trainEnd = trainStart + TRAIN_DAYS * DAY_MS
      const testEnd = Math.min(trainEnd + TEST_DAYS * DAY_MS, end)
      if (testEnd <= trainEnd) break
      folds.push({ start: trainStart, end: trainEnd })
      variants.forEach((variant, variantIndex) => {
        const train = backtestPairWindow(
          a,
          b,
          zByVariant[variantIndex],
          trainStart,
          trainEnd,
          variant,
        )
        const test = backtestPairWindow(
          a,
          b,
          zByVariant[variantIndex],
          trainEnd,
          testEnd,
          variant,
        )
        foldResults[variantIndex].push({ train, test })
      })
    }

    const selectedReturns: number[] = []
    const selectedCounts: Record<string, number> = {}
    let trades = 0
    for (let foldIndex = 0; foldIndex < folds.length; foldIndex += 1) {
      let bestIndex = -1
      let bestScore = -Infinity
      variants.forEach((variant, variantIndex) => {
        const entry = foldResults[variantIndex][foldIndex]
        if (!entry) return
        const value = score(entry.train)
        if (value > bestScore) {
          bestScore = value
          bestIndex = variantIndex
        }
      })
      if (bestIndex < 0) continue
      const chosen = variants[bestIndex]
      const test = foldResults[bestIndex][foldIndex].test
      selectedReturns.push(test.returnPct)
      trades += test.trades
      selectedCounts[chosen.label] = (selectedCounts[chosen.label] ?? 0) + 1
    }

    const aggregate = foldAggregate(selectedReturns)
    results.push({
      pair: `${coinA}-${coinB}`,
      folds: selectedReturns.length,
      positiveFolds: selectedReturns.filter((value) => value > 0).length,
      trades,
      ...aggregate,
      selectedCounts,
    })
  }

  console.log(
    JSON.stringify(
      {
        venue: "hyperliquid",
        resolution: "1h",
        days: DAYS,
        bars: [...series.values()].map((item) => ({
          coin: item.coin,
          bars: item.bars.length,
        })),
        results,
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
