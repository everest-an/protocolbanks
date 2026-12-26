import {
  bonferroniP,
  deflatedSharpeRatio,
  excessKurtosis,
  mean,
  normalCdf,
  normalInv,
  probabilityOfBacktestOverfitting,
  skewness,
  stdDev,
} from "@/lib/strategies/stats"

function constant(value: number, length: number): number[] {
  return Array.from({ length }, () => value)
}

describe("return moments", () => {
  it("computes mean and population std", () => {
    expect(mean([1, 2, 3, 4])).toBeCloseTo(2.5, 10)
    expect(stdDev([1, 2, 3, 4])).toBeCloseTo(Math.sqrt(1.25), 10)
    expect(stdDev(constant(0.01, 5))).toBe(0)
  })

  it("gives zero skew/kurtosis for a flat series and symmetric moments for symmetric returns", () => {
    expect(skewness(constant(0.01, 6))).toBe(0)
    expect(excessKurtosis(constant(0.01, 6))).toBe(0)
    expect(skewness([-2, -1, 0, 1, 2])).toBeCloseTo(0, 10)
    const rightTail = [...Array(19).fill(0.01), 0.30]
    expect(skewness(rightTail)).toBeGreaterThan(1)
    expect(excessKurtosis(rightTail)).toBeGreaterThan(2)
  })
})

describe("normal distribution helpers", () => {
  it("round-trips the inverse CDF", () => {
    for (const p of [0.001, 0.025, 0.1, 0.5, 0.9, 0.975, 0.999]) {
      expect(normalCdf(normalInv(p))).toBeCloseTo(p, 6)
    }
    expect(normalInv(0.5)).toBeCloseTo(0, 8)
    expect(normalInv(0.975)).toBeCloseTo(1.959964, 4)
  })
})

describe("deflated Sharpe ratio", () => {
  it("is bounded and increases with the observed Sharpe", () => {
    const low = deflatedSharpeRatio({ sharpe: 0.1, observations: 12, trials: 51 }).dsr
    const high = deflatedSharpeRatio({ sharpe: 0.6, observations: 12, trials: 51 }).dsr
    expect(low).toBeGreaterThanOrEqual(0)
    expect(high).toBeLessThanOrEqual(1)
    expect(high).toBeGreaterThan(low)
  })

  it("penalises more trials: the same Sharpe yields a lower DSR", () => {
    const few = deflatedSharpeRatio({ sharpe: 0.4, observations: 12, trials: 5 })
    const many = deflatedSharpeRatio({ sharpe: 0.4, observations: 12, trials: 500 })
    expect(few.expectedMaxSharpe).toBeLessThan(many.expectedMaxSharpe)
    expect(few.dsr).toBeGreaterThan(many.dsr)
  })

  it("is 0.5 at zero Sharpe with a single trial, and 0 for too few observations", () => {
    const neutral = deflatedSharpeRatio({ sharpe: 0, observations: 12, trials: 1 }).dsr
    expect(neutral).toBeCloseTo(0.5, 6)
    expect(deflatedSharpeRatio({ sharpe: 0.5, observations: 2, trials: 10 }).dsr).toBe(0)
    expect(deflatedSharpeRatio({ sharpe: Number.NaN, observations: 12, trials: 10 }).dsr).toBe(0)
  })
})

describe("bonferroni adjustment", () => {
  it("scales p by the trial count and caps at 1", () => {
    expect(bonferroniP(0.01, 51)).toBeCloseTo(0.51, 10)
    expect(bonferroniP(0.5, 4)).toBe(1)
    expect(bonferroniP(0.02, 0)).toBeCloseTo(0.02, 10)
    expect(bonferroniP(Number.NaN, 10)).toBe(1)
  })
})

describe("probability of backtest overfitting (CSCV)", () => {
  it("returns null when the input cannot support the test", () => {
    expect(probabilityOfBacktestOverfitting([constant(0.01, 16)])).toBeNull()
    expect(probabilityOfBacktestOverfitting([constant(0.01, 4), constant(0.02, 4)])).toBeNull()
  })

  it("is zero when the in-sample winner stays the out-of-sample winner", () => {
    const strong = constant(0.02, 16)
    const weak = constant(0.001, 16)
    const pbo = probabilityOfBacktestOverfitting([strong, weak, constant(0, 16)], { slices: 8 })
    expect(pbo).toBe(0)
  })

  it("flags an overfit trial that only wins in-sample", () => {
    const overfit = [...constant(0.05, 8), ...constant(-0.1, 8)]
    const steady = constant(0.001, 16)
    const pbo = probabilityOfBacktestOverfitting([overfit, steady, steady.map((v) => v * 0.5)], {
      slices: 8,
    })
    expect(pbo).not.toBeNull()
    expect(pbo!).toBeGreaterThan(0)
    expect(pbo!).toBeLessThanOrEqual(1)
  })

  it("is deterministic for the same input", () => {
    const a = [...constant(0.02, 8), ...constant(-0.02, 8)]
    const b = constant(0.003, 16)
    expect(probabilityOfBacktestOverfitting([a, b], { slices: 8 })).toBe(
      probabilityOfBacktestOverfitting([a, b], { slices: 8 }),
    )
  })
})
