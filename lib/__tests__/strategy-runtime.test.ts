import {
  evaluateRuntimeSignal,
  shouldExitRuntime,
  type RuntimeStrategy,
} from "../trading/strategy-runtime"

const base: RuntimeStrategy = {
  deploymentId: "dep-1",
  family: "momentum",
  params: {
    lookback: 12,
    entry: 0.5,
    exit: 0.2,
    fundingWeight: 0,
    takeProfitPct: 0.03,
    stopLossPct: 0.02,
  },
  label: "test",
  coins: ["BTC"],
}

function noisyTrend(length = 80, drift = 0.008): number[] {
  const closes: number[] = []
  let price = 100
  for (let index = 0; index < length; index += 1) {
    const noise = ((index * 9301 + 49297) % 233280) / 233280 - 0.5
    price *= 1 + drift + noise * 0.01
    closes.push(price)
  }
  return closes
}

function uptrend(): number[] {
  return noisyTrend(80, 0.008)
}

function downtrend(): number[] {
  return noisyTrend(80, -0.008)
}

describe("strategy runtime", () => {
  test("momentum goes long on an uptrend", () => {
    const signal = evaluateRuntimeSignal("BTC", uptrend(), 0, base)
    expect(signal?.side).toBe("long")
    expect(signal?.score).toBeGreaterThan(0)
  })

  test("momentum has no opinion on flat prices", () => {
    const flat = Array.from({ length: 40 }, () => 100)
    expect(evaluateRuntimeSignal("BTC", flat, 0, base)).toBeNull()
  })

  test("mean reversion buys a stretched down move and sells a stretched up move", () => {
    const meanReversion: RuntimeStrategy = {
      ...base,
      family: "mean_reversion",
      params: { ...base.params, entry: 1.5, exit: 0.3 },
    }
    const down = evaluateRuntimeSignal("BTC", downtrend(), 0, meanReversion)
    const up = evaluateRuntimeSignal("BTC", uptrend(), 0, meanReversion)
    expect(down?.side).toBe("long")
    expect(up?.side).toBe("short")
  })

  test("funding carry takes the side paid by funding", () => {
    const carry: RuntimeStrategy = {
      ...base,
      family: "funding_carry",
      params: { ...base.params, entry: 0.00001, exit: 0.000005 },
    }
    expect(evaluateRuntimeSignal("BTC", uptrend(), 0.00002, carry)?.side).toBe("short")
    expect(evaluateRuntimeSignal("BTC", uptrend(), -0.00002, carry)?.side).toBe("long")
    expect(evaluateRuntimeSignal("BTC", uptrend(), 0, carry)).toBeNull()
  })

  test("trend follows a fast/slow SMA spread", () => {
    const trend: RuntimeStrategy = {
      ...base,
      family: "trend",
      params: { ...base.params, lookback: 24, entry: 0.002, exit: 0.001 },
    }
    expect(evaluateRuntimeSignal("BTC", uptrend(), 0, trend)?.side).toBe("long")
    expect(evaluateRuntimeSignal("BTC", downtrend(), 0, trend)?.side).toBe("short")
  })

  test("breakout buys a new channel high and shorts a new low", () => {
    const breakout: RuntimeStrategy = {
      ...base,
      family: "breakout",
      params: { ...base.params, lookback: 24, entry: 0, exit: 0 },
    }
    const flat = Array.from({ length: 40 }, () => 100)
    expect(evaluateRuntimeSignal("BTC", [...flat, 130], 0, breakout)?.side).toBe("long")
    expect(evaluateRuntimeSignal("BTC", [...flat, 70], 0, breakout)?.side).toBe("short")
  })

  test("exit fires when the signal fades", () => {
    const flat = Array.from({ length: 40 }, () => 100)
    expect(shouldExitRuntime(flat, 0, base)).toBe(true)
    expect(shouldExitRuntime(uptrend(), 0, base)).toBe(false)
  })

  test("cross-sectional families are rotated by the portfolio path, not per-coin signals", () => {
    const xs: RuntimeStrategy = {
      ...base,
      family: "cross_sectional_momentum",
      params: { ...base.params, rebalanceBars: 12, topN: 1, crossSectionalMode: "momentum" },
    }
    expect(evaluateRuntimeSignal("BTC", uptrend(), 0, xs)).toBeNull()
    expect(shouldExitRuntime(uptrend(), 0, xs)).toBe(false)
  })
})
