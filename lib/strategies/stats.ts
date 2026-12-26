/**
 * Multiple-testing statistics for strategy validation: return moments, the
 * Deflated Sharpe Ratio (Bailey & López de Prado, 2014) and the Probability of
 * Backtest Overfitting via CSCV (Bailey, Borwein, López de Prado & Zhu).
 *
 * Pure functions, no I/O. Return series are fractions (0.01 = +1%).
 */

const EULER_MASCHERONI = 0.5772156649015329

export function mean(values: number[]): number {
  if (values.length === 0) return 0
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

/** Population standard deviation (divides by n). */
export function stdDev(values: number[]): number {
  if (values.length === 0) return 0
  const avg = mean(values)
  const variance = values.reduce((sum, value) => sum + (value - avg) ** 2, 0) / values.length
  return Math.sqrt(variance)
}

/** Population skewness; 0 for a flat series. */
export function skewness(values: number[]): number {
  const n = values.length
  if (n < 3) return 0
  const avg = mean(values)
  const sigma = stdDev(values)
  if (sigma === 0) return 0
  const third = values.reduce((sum, value) => sum + (value - avg) ** 3, 0) / n
  return third / sigma ** 3
}

/** Population excess kurtosis (normal = 0); 0 for a flat series. */
export function excessKurtosis(values: number[]): number {
  const n = values.length
  if (n < 4) return 0
  const avg = mean(values)
  const sigma = stdDev(values)
  if (sigma === 0) return 0
  const fourth = values.reduce((sum, value) => sum + (value - avg) ** 4, 0) / n
  return fourth / sigma ** 4 - 3
}

function erf(x: number): number {
  const sign = x < 0 ? -1 : 1
  const ax = Math.abs(x)
  const t = 1 / (1 + 0.3275911 * ax)
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-ax * ax)
  return sign * y
}

export function normalCdf(x: number): number {
  return 0.5 * (1 + erf(x / Math.SQRT2))
}

const INV_A = [
  -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2,
  -3.066479806614716e1, 2.506628277459239,
]
const INV_B = [
  -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1,
  -1.328068155288572e1,
]
const INV_C = [
  -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734,
  4.374664141464968, 2.938163982698783,
]
const INV_D = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416]
const P_LOW = 0.02425
const P_HIGH = 1 - P_LOW

/** Inverse standard normal CDF (Acklam's rational approximation). */
export function normalInv(p: number): number {
  const prob = Math.min(1 - 1e-12, Math.max(1e-12, p))
  if (prob < P_LOW) {
    const q = Math.sqrt(-2 * Math.log(prob))
    return (
      (((((INV_C[0] * q + INV_C[1]) * q + INV_C[2]) * q + INV_C[3]) * q + INV_C[4]) * q + INV_C[5]) /
      ((((INV_D[0] * q + INV_D[1]) * q + INV_D[2]) * q + INV_D[3]) * q + 1)
    )
  }
  if (prob <= P_HIGH) {
    const q = prob - 0.5
    const r = q * q
    return (
      ((((((INV_A[0] * r + INV_A[1]) * r + INV_A[2]) * r + INV_A[3]) * r + INV_A[4]) * r + INV_A[5]) * q) /
      (((((INV_B[0] * r + INV_B[1]) * r + INV_B[2]) * r + INV_B[3]) * r + INV_B[4]) * r + 1)
    )
  }
  const q = Math.sqrt(-2 * Math.log(1 - prob))
  return -(
    (((((INV_C[0] * q + INV_C[1]) * q + INV_C[2]) * q + INV_C[3]) * q + INV_C[4]) * q + INV_C[5]) /
    ((((INV_D[0] * q + INV_D[1]) * q + INV_D[2]) * q + INV_D[3]) * q + 1)
  )
}

export interface DeflatedSharpeInput {
  /** Sharpe ratio per observation (NOT annualized), e.g. mean/std of fold returns. */
  sharpe: number
  observations: number
  skewness?: number
  /** Excess kurtosis of the return series (normal = 0). */
  excessKurtosis?: number
  /** Number of independent trials searched (>= 1). */
  trials: number
  /** Std of Sharpe across trials; defaults to the single-series estimator error. */
  sharpeStd?: number
}

export interface DeflatedSharpeResult {
  /** Probability that the true Sharpe exceeds zero after deflation. Range 0..1. */
  dsr: number
  /** Expected maximum Sharpe under the null across `trials`. */
  expectedMaxSharpe: number
}

export function deflatedSharpeRatio(input: DeflatedSharpeInput): DeflatedSharpeResult {
  const n = Math.floor(input.observations)
  const sharpe = input.sharpe
  if (!Number.isFinite(sharpe) || !Number.isFinite(n) || n < 3) {
    return { dsr: 0, expectedMaxSharpe: 0 }
  }
  const trials = Math.max(1, Math.floor(input.trials))
  const skew = input.skewness ?? 0
  const rawKurtosis = (input.excessKurtosis ?? 0) + 3
  const varianceTerm = Math.max(1e-9, 1 - skew * sharpe + ((rawKurtosis - 1) / 4) * sharpe * sharpe)
  const sharpeStd =
    input.sharpeStd && input.sharpeStd > 0
      ? input.sharpeStd
      : Math.sqrt(varianceTerm / (n - 1))
  const expectedMaxSharpe =
    trials <= 1
      ? 0
      : sharpeStd *
        ((1 - EULER_MASCHERONI) * normalInv(1 - 1 / trials) +
          EULER_MASCHERONI * normalInv(1 - 1 / (trials * Math.E)))
  const z = (sharpe - expectedMaxSharpe) / Math.sqrt(varianceTerm / (n - 1))
  const dsr = Number.isFinite(z) ? normalCdf(z) : sharpe > 0 ? 1 : 0
  return { dsr, expectedMaxSharpe }
}

export function bonferroniP(p: number, trials: number): number {
  if (!Number.isFinite(p)) return 1
  const n = Math.max(1, Math.ceil(trials))
  return Math.min(1, Math.max(0, p) * n)
}

function combinations(n: number, k: number): number[][] {
  const out: number[][] = []
  const pick: number[] = []
  const walk = (start: number) => {
    if (pick.length === k) {
      out.push([...pick])
      return
    }
    for (let index = start; index <= n - (k - pick.length); index += 1) {
      pick.push(index)
      walk(index + 1)
      pick.pop()
    }
  }
  walk(0)
  return out
}

function compound(returns: number[]): number {
  let value = 1
  for (const r of returns) value *= 1 + r
  return value
}

/**
 * Probability of Backtest Overfitting by Combinatorially Symmetric
 * Cross-Validation: split each trial's return series into `slices` blocks; for
 * every choice of half the blocks as in-sample, pick the best trial there and
 * record its out-of-sample rank. PBO is the fraction of combinations where the
 * in-sample winner lands below the out-of-sample median. Returns null when the
 * input cannot support the test (caller should treat null as failure).
 */
export function probabilityOfBacktestOverfitting(
  returnsByTrial: number[][],
  options: { slices?: number } = {},
): number | null {
  const trialCount = returnsByTrial.length
  if (trialCount < 2) return null
  const minLength = Math.min(...returnsByTrial.map((series) => series.length))
  if (!Number.isFinite(minLength) || minLength < 8) return null
  let slices = Math.min(12, Math.max(4, Math.floor(options.slices ?? 8)))
  if (slices % 2 !== 0) slices -= 1
  if (minLength < slices) return null
  const blockLength = Math.floor(minLength / slices)
  const blocks: number[][][] = returnsByTrial.map((series) => {
    const out: number[][] = []
    for (let slice = 0; slice < slices; slice += 1) {
      out.push(series.slice(slice * blockLength, (slice + 1) * blockLength))
    }
    return out
  })
  const allSlices = Array.from({ length: slices }, (_, index) => index)
  const combos = combinations(slices, slices / 2)
  let overfit = 0
  for (const inSampleSlices of combos) {
    const inSampleSet = new Set(inSampleSlices)
    const outSampleSlices = allSlices.filter((index) => !inSampleSet.has(index))
    const inSampleScores = blocks.map((trial) =>
      compound(inSampleSlices.flatMap((index) => trial[index])),
    )
    let best = 0
    for (let trial = 1; trial < trialCount; trial += 1) {
      if (inSampleScores[trial] > inSampleScores[best]) best = trial
    }
    const outSampleScores = blocks.map((trial) =>
      compound(outSampleSlices.flatMap((index) => trial[index])),
    )
    let worse = 0
    let equal = 0
    for (let trial = 0; trial < trialCount; trial += 1) {
      if (trial === best) continue
      if (outSampleScores[trial] < outSampleScores[best]) worse += 1
      else if (outSampleScores[trial] === outSampleScores[best]) equal += 1
    }
    // Relative OOS rank: 1 = worst, trialCount = best.
    const rank = 1 + worse + equal / 2
    const omega = rank / (trialCount + 1)
    const logit = Math.log(omega / (1 - omega))
    if (logit <= 0) overfit += 1
  }
  return overfit / combos.length
}
