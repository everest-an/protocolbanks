import {
  backtestBars,
  chopFilterAllows,
  type StrategyParams,
} from "../strategies/backtest"
import type { MarketBar } from "../strategies/market-data"

const HOUR = 3_600_000

function barsFromCloses(closes: number[]): MarketBar[] {
  return closes.map((close, index) => ({
    t: index * HOUR,
    o: close,
    h: close * 1.001,
    l: close * 0.999,
    c: close,
    v: 1,
    funding: 0,
  }))
}

const FILTER: StrategyParams = {
  lookback: 24,
  entry: 1,
  exit: 0.3,
  takeProfitPct: 0.03,
  stopLossPct: 0.02,
  regimeFilter: "chop",
  regimeLookback: 720,
  regimeTrendThresholdPct: 5,
}

describe("lagged chop filter", () => {
  test("needs a full trailing window before it allows a trade", () => {
    const closes = Array.from({ length: 100 }, () => 100)
    expect(chopFilterAllows(FILTER, closes, 50)).toBe(false)
  })

  test("allows a range-bound trailing window", () => {
    const closes = Array.from({ length: 721 }, (_, index) => 100 + (index % 2))
    expect(chopFilterAllows(FILTER, closes, 720)).toBe(true)
  })

  test("blocks a trailing window outside the trend threshold", () => {
    const closes = Array.from({ length: 721 }, (_, index) => 100 + index * 0.1)
    expect(chopFilterAllows(FILTER, closes, 720)).toBe(false)
  })

  test("a blocked filter produces no trades in a strong trend", () => {
    const closes = Array.from({ length: 1_000 }, (_, index) => 100 + index * 0.1)
    const bars = barsFromCloses(closes)
    const filtered = backtestBars(bars, "mean_reversion", FILTER)
    const baseline = backtestBars(bars, "mean_reversion", {
      ...FILTER,
      regimeFilter: undefined,
    })

    expect(filtered.trades).toBe(0)
    expect(Math.abs(filtered.returnPct)).toBeLessThan(0.01)
    expect(baseline.trades).toBeGreaterThan(0)
  })

  test("warmup bars are not traded or measured", () => {
    const closes = Array.from({ length: 1_000 }, (_, index) => 100 + index * 0.1)
    const bars = barsFromCloses(closes)
    const result = backtestBars(
      bars,
      "mean_reversion",
      { ...FILTER, regimeFilter: undefined },
      { warmupBars: 999, metricsStartIndex: 999 },
    )

    expect(result.trades).toBe(0)
    expect(result.returnPct).toBe(0)
  })
})
