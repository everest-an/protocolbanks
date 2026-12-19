/**
 * Pure technical indicator helpers used by the strategy backtest engine.
 * All functions return arrays aligned with the input; leading values that
 * cannot yet be computed are `NaN` so callers can skip warmup bars safely.
 */

export function emaSeries(values: number[], period: number): number[] {
  const n = values.length
  const out = new Array<number>(n).fill(NaN)
  if (period <= 0 || n === 0) return out
  const alpha = 2 / (period + 1)
  let prev = NaN
  let count = 0
  for (let i = 0; i < n; i += 1) {
    const value = values[i]
    if (!Number.isFinite(value)) continue
    if (!Number.isFinite(prev)) {
      prev = value
      count += 1
      if (count >= period) out[i] = prev
      continue
    }
    prev = alpha * value + (1 - alpha) * prev
    count += 1
    if (count >= period) out[i] = prev
  }
  return out
}

export function rsiSeries(closes: number[], period = 14): number[] {
  const n = closes.length
  const out = new Array<number>(n).fill(NaN)
  if (period <= 0 || n < period + 1) return out
  let avgGain = 0
  let avgLoss = 0
  for (let i = 1; i <= period; i += 1) {
    const delta = closes[i] - closes[i - 1]
    avgGain += Math.max(delta, 0)
    avgLoss += Math.max(-delta, 0)
  }
  avgGain /= period
  avgLoss /= period
  out[period] = rsiFromAverages(avgGain, avgLoss)
  for (let i = period + 1; i < n; i += 1) {
    const delta = closes[i] - closes[i - 1]
    avgGain = (avgGain * (period - 1) + Math.max(delta, 0)) / period
    avgLoss = (avgLoss * (period - 1) + Math.max(-delta, 0)) / period
    out[i] = rsiFromAverages(avgGain, avgLoss)
  }
  return out
}

function rsiFromAverages(avgGain: number, avgLoss: number): number {
  if (avgLoss === 0) return avgGain === 0 ? 50 : 100
  const rs = avgGain / avgLoss
  return 100 - 100 / (1 + rs)
}

export interface MacdSeries {
  macd: number[]
  signal: number[]
  histogram: number[]
}

export function macdSeries(
  closes: number[],
  fast = 12,
  slow = 26,
  signalPeriod = 9,
): MacdSeries {
  const n = closes.length
  const fastEma = emaSeries(closes, fast)
  const slowEma = emaSeries(closes, slow)
  const macd = new Array<number>(n).fill(NaN)
  for (let i = 0; i < n; i += 1) {
    if (Number.isFinite(fastEma[i]) && Number.isFinite(slowEma[i])) {
      macd[i] = fastEma[i] - slowEma[i]
    }
  }
  const signal = emaSeries(macd, signalPeriod)
  const histogram = new Array<number>(n).fill(NaN)
  for (let i = 0; i < n; i += 1) {
    if (Number.isFinite(macd[i]) && Number.isFinite(signal[i])) {
      histogram[i] = macd[i] - signal[i]
    }
  }
  return { macd, signal, histogram }
}

export function atrSeries(
  highs: number[],
  lows: number[],
  closes: number[],
  period = 14,
): number[] {
  const n = closes.length
  const out = new Array<number>(n).fill(NaN)
  if (period <= 0 || n < period + 1) return out
  let sum = 0
  for (let i = 1; i <= period; i += 1) {
    sum += trueRange(highs[i], lows[i], closes[i - 1])
  }
  let atr = sum / period
  out[period] = atr
  for (let i = period + 1; i < n; i += 1) {
    const tr = trueRange(highs[i], lows[i], closes[i - 1])
    atr = (atr * (period - 1) + tr) / period
    out[i] = atr
  }
  return out
}

function trueRange(high: number, low: number, prevClose: number): number {
  return Math.max(high - low, Math.abs(high - prevClose), Math.abs(low - prevClose))
}

/** Rolling z-score of volume (log volume, with a small epsilon). */
export function volumeZSeries(volumes: number[], period = 20): number[] {
  const n = volumes.length
  const out = new Array<number>(n).fill(NaN)
  if (period <= 1 || n < period) return out
  const logs = volumes.map((v) => Math.log(Math.max(v, 1e-12)))
  for (let i = period - 1; i < n; i += 1) {
    const window = logs.slice(i - period + 1, i + 1)
    const mean = window.reduce((sum, value) => sum + value, 0) / period
    const variance =
      window.reduce((sum, value) => sum + (value - mean) ** 2, 0) / period
    const sd = Math.sqrt(variance)
    out[i] = sd > 1e-12 ? (logs[i] - mean) / sd : 0
  }
  return out
}
