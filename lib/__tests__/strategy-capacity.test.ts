import { backtestBars } from "@/lib/strategies/backtest"
import { capacityCurve } from "@/lib/strategies/capacity"
import type { MarketSeries } from "@/lib/strategies/market-data"

const HOUR_MS = 3_600_000
const PARAMS = { lookback: 12, entry: 0, exit: 0, takeProfitPct: 0.05, stopLossPct: 0.5 }

function trendingCoin(coin: string, count: number): MarketSeries {
  const bars = []
  const start = Date.UTC(2026, 0, 1)
  let price = 100
  for (let index = 0; index < count; index += 1) {
    price *= 1.0012
    bars.push({
      t: start + index * HOUR_MS,
      o: price,
      h: price * 1.0005,
      l: price * 0.9995,
      c: price,
      v: 1_000,
      funding: 0,
    })
  }
  return { coin, bars }
}

describe("capacity model", () => {
  const market = [trendingCoin("BTC", 400), trendingCoin("ETH", 400)]

  it("initialEquityUsd scales dollar fees with capital", () => {
    const small = backtestBars(market[0].bars, "breakout", PARAMS, { initialEquityUsd: 10_000 })
    const big = backtestBars(market[0].bars, "breakout", PARAMS, { initialEquityUsd: 1_000_000 })
    expect(small.trades).toBeGreaterThan(0)
    expect(big.trades).toBe(small.trades)
    expect(big.feesUsd).toBeGreaterThan(small.feesUsd * 50)
  })

  it("shows return decay as size grows under the impact model", () => {
    const report = capacityCurve({
      family: "breakout",
      params: PARAMS,
      market,
      sizesUsd: [10_000, 1_000_000, 10_000_000],
      impactBpsPerPctVolume: 10,
    })
    expect(report.points.map((point) => point.sizeUsd)).toEqual([10_000, 1_000_000, 10_000_000])
    expect(report.points[0].trades).toBeGreaterThan(0)
    expect(report.points[1].returnPct).toBeLessThanOrEqual(report.points[0].returnPct)
    expect(report.points[2].returnPct).toBeLessThanOrEqual(report.points[1].returnPct)
    const passing = report.points.filter(
      (point) => point.returnPct > 0 && point.sharpe > 0.5 && point.maxDrawdownPct <= 15,
    )
    expect(report.capacityUsd).toBe(
      passing.length ? Math.max(...passing.map((point) => point.sizeUsd)) : null,
    )
  })

  it("with zero impact, relative return is size-invariant while dollar fees scale", () => {
    const report = capacityCurve({
      family: "breakout",
      params: PARAMS,
      market,
      sizesUsd: [10_000, 1_000_000],
      impactBpsPerPctVolume: 0,
    })
    expect(report.points[1].returnPct).toBeCloseTo(report.points[0].returnPct, 2)
    expect(report.points[1].feesUsd).toBeGreaterThan(report.points[0].feesUsd * 50)
  })
})
