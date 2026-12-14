import {
  aggregateResults,
  backtestBars,
  backtestCrossSectional,
  buildStrategyVariants,
  scoreAggregate,
  type BacktestResult,
} from "../strategies/backtest"
import type { MarketBar, MarketSeries } from "../strategies/market-data"

function bars(closes: number[], funding = 0): MarketBar[] {
  return closes.map((close, index) => ({
    t: index * 3_600_000,
    o: close,
    h: close * 1.004,
    l: close * 0.996,
    c: close,
    v: 1_000,
    funding,
  }))
}

function trendWithReversals(length = 300): number[] {
  const closes: number[] = []
  let price = 100
  for (let i = 0; i < length; i += 1) {
    // Deterministic pseudo-random returns with a mild upward drift.
    const noise = ((i * 9301 + 49297) % 233280) / 233280 - 0.5
    price *= 1 + 0.002 + noise * 0.02
    closes.push(price)
  }
  return closes
}

describe("strategy tournament", () => {
  test("builds the expected parameter grid", () => {
    const variants = buildStrategyVariants()
    expect(variants.length).toBe(53)
    expect(new Set(variants.map((variant) => variant.family))).toEqual(
      new Set([
        "momentum",
        "mean_reversion",
        "funding_carry",
        "trend",
        "breakout",
        "cross_sectional_momentum",
        "cross_sectional_mean_reversion",
      ]),
    )
    expect(new Set(variants.map((variant) => variant.label)).size).toBe(variants.length)
  })

  test("flat prices produce no trades", () => {
    const result = backtestBars(
      bars(Array.from({ length: 200 }, () => 100)),
      "momentum",
      { lookback: 24, entry: 0.5, exit: 0.2, takeProfitPct: 0.03, stopLossPct: 0.02 },
    )
    expect(result.trades).toBe(0)
    expect(result.returnPct).toBe(0)
    expect(result.maxDrawdownPct).toBe(0)
  })

  test("momentum trades a trending series and returns finite metrics", () => {
    const result = backtestBars(bars(trendWithReversals()), "momentum", {
      lookback: 12,
      entry: 0.5,
      exit: 0.2,
      fundingWeight: 0,
      takeProfitPct: 0.03,
      stopLossPct: 0.02,
    })
    expect(result.trades).toBeGreaterThan(0)
    expect(Number.isFinite(result.returnPct)).toBe(true)
    expect(Number.isFinite(result.sharpe)).toBe(true)
    expect(result.equity.length).toBeGreaterThan(100)
  })

  test("funding carry enters when funding is extreme", () => {
    const result = backtestBars(bars(trendWithReversals(), 0.00002), "funding_carry", {
      lookback: 24,
      entry: 0.00001,
      exit: 0.000005,
      takeProfitPct: 0.02,
      stopLossPct: 0.02,
    })
    expect(result.trades).toBeGreaterThan(0)
    expect(Number.isFinite(result.fundingUsd)).toBe(true)
  })

  test("cross-sectional momentum trades a three-coin panel", () => {
    const panel: MarketSeries[] = [
      { coin: "BTC", bars: bars(trendWithReversals()) },
      {
        coin: "ETH",
        bars: bars(Array.from({ length: 300 }, (_, index) => 100 * 1.004 ** index)),
      },
      {
        coin: "SOL",
        bars: bars(Array.from({ length: 300 }, (_, index) => 100 * 1.002 ** index)),
      },
    ]
    const result = backtestCrossSectional(panel, {
      lookback: 12,
      rebalanceBars: 6,
      topN: 1,
      entry: 0,
      exit: 0,
      takeProfitPct: 0.03,
      stopLossPct: 0.02,
    })
    expect(result.coins).toBe(3)
    expect(result.trades).toBeGreaterThan(0)
    expect(Number.isFinite(result.returnPct)).toBe(true)
  })

  test("cross-sectional mean reversion reverses the ranking", () => {
    const length = 300
    const panel: MarketSeries[] = [
      {
        coin: "BTC",
        bars: bars(Array.from({ length }, (_, index) => 100 * 1.01 ** index)),
      },
      { coin: "ETH", bars: bars(Array.from({ length }, () => 100)) },
      {
        coin: "SOL",
        bars: bars(Array.from({ length }, (_, index) => 100 * 0.99 ** index)),
      },
    ]
    const base = {
      lookback: 12,
      rebalanceBars: 6,
      topN: 1,
      entry: 0,
      exit: 0,
      takeProfitPct: 0.03,
      stopLossPct: 0.02,
    }
    const momentum = backtestCrossSectional(panel, {
      ...base,
      crossSectionalMode: "momentum",
    })
    const reversion = backtestCrossSectional(panel, {
      ...base,
      crossSectionalMode: "mean_reversion",
    })

    expect(momentum.trades).toBeGreaterThan(0)
    expect(reversion.trades).toBeGreaterThan(0)
    expect(momentum.returnPct).toBeGreaterThan(reversion.returnPct)
  })

  test("aggregate and gate reject weak results", () => {
    const weak: BacktestResult = {
      returnPct: -8,
      buyHoldPct: 12,
      maxDrawdownPct: 30,
      sharpe: -0.5,
      trades: 3,
      winRate: 33,
      feesUsd: 10,
      fundingUsd: 0,
      equity: [10_000, 9_200],
    }
    const aggregate = aggregateResults([weak])
    const scored = scoreAggregate(aggregate, [aggregate, aggregate, aggregate])
    expect(scored.passed).toBe(false)
  })
})
