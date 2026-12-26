import {
  aggregateRegimes,
  classifyWindow,
  classifyWindowLagged,
  type FoldRegime,
} from "../strategies/regimes"

const HOUR = 3_600_000
const START = 1_700_000_000_000
const BARS = 120
const CONFIG = {
  trendThresholdPct: 5,
  volThresholdPct: 60,
  dispersionThresholdPct: 8,
}

function series(coin: string, closes: number[]) {
  return {
    coin,
    bars: closes.map((close, index) => ({
      t: START + index * HOUR,
      o: close,
      h: close,
      l: close,
      c: close,
      v: 1,
      funding: 0,
    })),
  }
}

function linear(from: number, to: number, count = BARS): number[] {
  return Array.from(
    { length: count },
    (_, index) => from + ((to - from) * index) / (count - 1),
  )
}

describe("regime classification", () => {
  test("labels a rising low-vol market with wide dispersion", () => {
    const market = [
      series("BTC", linear(100, 110)),
      series("ETH", linear(100, 90)),
      series("SOL", linear(100, 105)),
    ]
    const regime = classifyWindow(
      market,
      START,
      START + BARS * HOUR,
      CONFIG,
      "1h",
    )
    expect(regime.trend).toBe("trend_up")
    expect(regime.volatility).toBe("low_vol")
    expect(regime.dispersion).toBe("high_dispersion")
  })

  test("labels a flat, volatile market as chop", () => {
    const chop = Array.from({ length: BARS }, (_, index) =>
      index % 2 === 0 ? 100 : 101,
    )
    const market = [
      series("BTC", chop),
      series("ETH", chop),
      series("SOL", chop),
    ]
    const regime = classifyWindow(
      market,
      START,
      START + BARS * HOUR,
      CONFIG,
      "1h",
    )
    expect(regime.trend).toBe("chop")
    expect(regime.volatility).toBe("high_vol")
    expect(regime.dispersion).toBe("low_dispersion")
  })
})

describe("regime aggregation", () => {
  test("groups fold returns by every label the fold carries", () => {
    const base = {
      volatility: "low_vol" as const,
      dispersion: "low_dispersion" as const,
    }
    const folds: Array<{ regime: FoldRegime; returnPct: number }> = [
      {
        regime: {
          ...base,
          trend: "trend_up",
          labels: ["trend_up", "low_vol", "low_dispersion"],
        },
        returnPct: 2,
      },
      {
        regime: {
          ...base,
          trend: "trend_up",
          labels: ["trend_up", "low_vol", "low_dispersion"],
        },
        returnPct: 3,
      },
      {
        regime: {
          ...base,
          trend: "chop",
          labels: ["chop", "low_vol", "low_dispersion"],
        },
        returnPct: -1,
      },
    ]

    const matrix = aggregateRegimes(folds)
    expect(matrix["trend:trend_up"]).toEqual({
      folds: 2,
      avgReturnPct: 2.5,
      winRate: 100,
    })
    expect(matrix["trend:chop"]).toEqual({
      folds: 1,
      avgReturnPct: -1,
      winRate: 0,
    })
    expect(matrix["dispersion:low_dispersion"].folds).toBe(3)
  })
})

describe("lagged regime labels (no lookahead)", () => {
  test("labels the window from the 30 days before it, not from the window itself", () => {
    const labelBars = 30 * 24
    const windowBars = 10 * 24
    const closes = [...linear(100, 120, labelBars), ...linear(120, 120, windowBars)]
    const flat = Array.from({ length: labelBars + windowBars }, () => 100)
    const market = [series("BTC", closes), series("ETH", flat), series("SOL", flat)]
    const windowStart = START + labelBars * HOUR
    const windowEnd = windowStart + windowBars * HOUR

    expect(classifyWindow(market, windowStart, windowEnd, CONFIG, "1h").trend).toBe("chop")
    const lagged = classifyWindowLagged(market, windowStart, windowEnd, CONFIG, "1h")
    expect(lagged).not.toBeNull()
    expect(lagged!.trend).toBe("trend_up")
  })

  test("returns null when there is not enough history before the window", () => {
    const market = [series("BTC", linear(100, 110, 120))]
    const windowStart = START + 10 * HOUR
    expect(classifyWindowLagged(market, windowStart, windowStart + 24 * HOUR, CONFIG, "1h")).toBeNull()
  })
})
