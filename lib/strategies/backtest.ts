import { momentumZ } from "@/lib/trading/strategies"
import { atrSeries, emaSeries, macdSeries, rsiSeries, volumeZSeries } from "@/lib/trading/indicators"
import type { MarketBar, MarketSeries } from "./market-data"

export type StrategyFamily =
  | "momentum"
  | "mean_reversion"
  | "funding_carry"
  | "trend"
  | "breakout"
  | "indicator"
  | "liquidation_fade"
  | "cross_sectional_momentum"
  | "cross_sectional_mean_reversion"

export interface StrategyParams {
  lookback: number
  entry: number
  exit: number
  fundingWeight?: number
  takeProfitPct: number
  stopLossPct: number
  rebalanceBars?: number
  topN?: number
  /** Only take mean-reversion entries when the trailing window is range-bound. */
  regimeFilter?: "chop"
  regimeLookback?: number
  regimeTrendThresholdPct?: number
  /** Cross-sectional ranking direction; defaults to momentum. */
  crossSectionalMode?: "momentum" | "mean_reversion"
  /** Indicator family configuration (RSI / MACD / EMA / ATR / volume filters). */
  indicatorMode?: "rsi_reversion" | "macd_trend" | "ema_trend" | "rsi_macd_combo" | "momentum_filtered"
  /** Require MACD/signal agreement for momentum_filtered entries/exits. */
  requireMacd?: boolean
  /** Require fast EMA above/below slow EMA for momentum_filtered entries. */
  useTrendFilter?: boolean
  /** Bars to wait after an exit before allowing the next entry. */
  cooldownBars?: number
  rsiPeriod?: number
  rsiOversold?: number
  rsiOverbought?: number
  rsiExit?: number
  macdFast?: number
  macdSlow?: number
  macdSignal?: number
  emaFast?: number
  emaSlow?: number
  atrPeriod?: number
  atrMaxPct?: number
  volumePeriod?: number
  volumeMinZ?: number
}

export interface StrategyVariant {
  family: StrategyFamily
  params: StrategyParams
  label: string
}

export interface BacktestMetrics {
  returnPct: number
  buyHoldPct: number
  maxDrawdownPct: number
  sharpe: number
  trades: number
  winRate: number
  feesUsd: number
  fundingUsd: number
}

export interface BacktestResult extends BacktestMetrics {
  equity: number[]
}

export interface BacktestOptions {
  /**
   * Leading bars used only to warm indicators. No trades or metrics are
   * recorded before this index, so a regime filter can see history that is
   * older than the measured window.
   */
  warmupBars?: number
  /** First equity-curve index used for Sharpe; defaults to the trading start. */
  metricsStartIndex?: number
  /** Optional execution-cost overrides for stress tests (defaults are venue baselines). */
  feeRate?: number
  slippageRate?: number
  /** Additional linear market impact in bps per 1% of hourly bar volume. */
  impactBpsPerPctVolume?: number
  /** Starting capital in USD (default 10,000). Used by capacity studies so the impact model sees real size. */
  initialEquityUsd?: number
  /** Volatility-target overlay: annualized target %, scales entry notional down when vol is higher. */
  volTargetPct?: number
  /** Lookback bars for realized vol (default 168h). */
  volLookback?: number
  /** Reduce entry size when current drawdown exceeds this percentage. */
  drawdownThrottlePct?: number
  /** Scale applied when drawdown throttle is active (default 0.5). */
  drawdownThrottleScale?: number
}

const INITIAL_EQUITY = 10_000
const FEE_RATE = 0.00045
const SLIPPAGE_RATE = 0.0005
const HOURS_PER_YEAR = 24 * 365

function round(value: number, digits = 2): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function fundingScore(fundingPerHour: number): number {
  return Math.max(-1, Math.min(1, -fundingPerHour / 0.00002))
}

export function buildStrategyVariants(): StrategyVariant[] {
  const variants: StrategyVariant[] = []
  const takeProfitPct = 0.03
  const stopLossPct = 0.02

  for (const lookback of [12, 24, 48]) {
    for (const fundingWeight of [0, 0.4]) {
      // The funding tilt compresses the combined score to [-1, 1], so its
      // entry grid is lower than the price-only grid.
      const entries = fundingWeight ? [0.3, 0.45, 0.6] : [0.5, 0.8, 1.0]
      for (const entry of entries) {
        variants.push({
          family: "momentum",
          params: { lookback, entry, exit: 0.2, fundingWeight, takeProfitPct, stopLossPct },
          label: `Momentum ${lookback}h · entry ${entry}${fundingWeight ? " · funding 40%" : ""}`,
        })
      }
    }
  }

  for (const lookback of [12, 24, 48]) {
    for (const entry of [1.0, 1.5, 2.0]) {
      variants.push({
        family: "mean_reversion",
        params: { lookback, entry, exit: 0.3, takeProfitPct, stopLossPct },
        label: `Mean reversion ${lookback}h · entry ${entry}`,
      })
    }
  }

  for (const entry of [0.00001, 0.00002]) {
    variants.push({
      family: "funding_carry",
      params: { lookback: 24, entry, exit: entry * 0.5, takeProfitPct: 0.02, stopLossPct: 0.02 },
      label: `Funding carry · ${(entry * 100).toFixed(3)}%/h`,
    })
  }

  for (const lookback of [24, 48, 96]) {
    for (const entry of [0.002, 0.005, 0.01]) {
      variants.push({
        family: "trend",
        params: { lookback, entry, exit: 0.001, takeProfitPct, stopLossPct },
        label: `Trend ${lookback} · spread ${(entry * 100).toFixed(1)}%`,
      })
    }
  }

  for (const lookback of [24, 48, 96]) {
    variants.push({
      family: "breakout",
      params: { lookback, entry: 0, exit: 0, takeProfitPct, stopLossPct },
      label: `Breakout ${lookback}`,
    })
  }

  for (const mode of ["momentum", "mean_reversion"] as const) {
    const family =
      mode === "momentum"
        ? "cross_sectional_momentum"
        : "cross_sectional_mean_reversion"
    for (const lookback of [24, 48, 96]) {
      for (const rebalanceBars of [12, 24]) {
        variants.push({
          family,
          params: {
            lookback,
            rebalanceBars,
            topN: 1,
            entry: 0,
            exit: 0,
            takeProfitPct,
            stopLossPct,
            crossSectionalMode: mode,
          },
          label: `Cross-sectional ${mode === "momentum" ? "momentum" : "mean reversion"} ${lookback} · rebalance ${rebalanceBars}`,
        })
      }
    }
  }

  return variants
}

/**
 * Research variants: mean reversion only trades when the trailing 30-day
 * return is inside ±5%. The filter uses only closed bars, so a signal at bar i
 * is filled at i+1. Kept separate from the production grid until it has a
 * positive walk-forward and a paper record.
 */
export function buildMeanReversionChopVariants(): StrategyVariant[] {
  const variants: StrategyVariant[] = []
  const takeProfitPct = 0.03
  const stopLossPct = 0.02

  for (const lookback of [12, 24, 48]) {
    for (const entry of [1.0, 1.5, 2.0]) {
      variants.push({
        family: "mean_reversion",
        params: {
          lookback,
          entry,
          exit: 0.3,
          takeProfitPct,
          stopLossPct,
          regimeFilter: "chop",
          regimeLookback: 24 * 30,
          regimeTrendThresholdPct: 5,
        },
        label: `Mean reversion ${lookback}h · entry ${entry} · chop filter`,
      })
    }
  }

  return variants
}

export function simpleAverage(closes: number[], end: number, lookback: number): number | null {
  if (lookback <= 0 || end - lookback < 0) return null
  let sum = 0
  for (let index = end - lookback; index < end; index += 1) sum += closes[index]
  return sum / lookback
}

/** Fast/slow SMA spread, relative to the slow average. */
export function trendSpread(closes: number[], index: number, slow: number): number | null {
  const fast = Math.max(3, Math.round(slow / 4))
  const fastAvg = simpleAverage(closes, index + 1, fast)
  const slowAvg = simpleAverage(closes, index + 1, slow)
  if (fastAvg === null || slowAvg === null || slowAvg <= 0) return null
  return fastAvg / slowAvg - 1
}

export function priorChannel(
  closes: number[],
  index: number,
  lookback: number,
): { high: number; low: number } | null {
  if (index < lookback) return null
  let high = -Infinity
  let low = Infinity
  for (let cursor = index - lookback; cursor < index; cursor += 1) {
    high = Math.max(high, closes[cursor])
    low = Math.min(low, closes[cursor])
  }
  return Number.isFinite(high) && Number.isFinite(low) ? { high, low } : null
}

export function chopFilterAllows(
  params: StrategyParams,
  closes: number[],
  index: number,
): boolean {
  if (params.regimeFilter !== "chop") return true
  const lookback = params.regimeLookback ?? 24 * 30
  const threshold = params.regimeTrendThresholdPct ?? 5
  if (index < lookback) return false
  const past = closes[index - lookback]
  if (!(past > 0)) return false
  const trailingReturnPct = (closes[index] / past - 1) * 100
  return Math.abs(trailingReturnPct) < threshold
}

interface IndicatorContext {
  rsi: number[]
  macd: number[]
  macdSignal: number[]
  emaFast: number[]
  emaSlow: number[]
  atr: number[]
  volumeZ: number[]
}

function buildLiquidationZ(bars: MarketBar[], lookback: number): number[] {
  const n = bars.length
  const values = new Array<number>(n).fill(NaN)
  for (let i = 0; i < n; i += 1) {
    const longLiq = bars[i].longLiqUsd
    const shortLiq = bars[i].shortLiqUsd
    const oi = bars[i].openInterestUsd
    if (
      longLiq !== undefined &&
      shortLiq !== undefined &&
      oi !== undefined &&
      Number.isFinite(longLiq) &&
      Number.isFinite(shortLiq) &&
      Number.isFinite(oi) &&
      oi > 0
    ) {
      values[i] = (longLiq - shortLiq) / oi
    }
  }
  const out = new Array<number>(n).fill(NaN)
  const window = Math.max(10, Math.round(lookback))
  for (let i = window - 1; i < n; i += 1) {
    let sum = 0
    let count = 0
    for (let j = i - window + 1; j <= i; j += 1) {
      if (Number.isFinite(values[j])) {
        sum += values[j]
        count += 1
      }
    }
    if (count < Math.max(5, Math.floor(window * 0.5))) continue
    const mean = sum / count
    let variance = 0
    for (let j = i - window + 1; j <= i; j += 1) {
      if (Number.isFinite(values[j])) {
        const d = values[j] - mean
        variance += d * d
      }
    }
    const sd = Math.sqrt(variance / count)
    if (sd > 1e-12) out[i] = (values[i] - mean) / sd
  }
  return out
}

function buildIndicatorContext(bars: MarketBar[], params: StrategyParams): IndicatorContext {
  const closes = bars.map((bar) => bar.c)
  const highs = bars.map((bar) => bar.h)
  const lows = bars.map((bar) => bar.l)
  const volumes = bars.map((bar) => bar.v)
  const rsiPeriod = params.rsiPeriod ?? 6
  const macdFast = params.macdFast ?? 12
  const macdSlow = params.macdSlow ?? 26
  const macdSignalPeriod = params.macdSignal ?? 9
  const emaFastPeriod = params.emaFast ?? 20
  const emaSlowPeriod = params.emaSlow ?? 50
  const atrPeriod = params.atrPeriod ?? 14
  const volumePeriod = params.volumePeriod ?? 20
  const macd = macdSeries(closes, macdFast, macdSlow, macdSignalPeriod)
  return {
    rsi: rsiSeries(closes, rsiPeriod),
    macd: macd.macd,
    macdSignal: macd.signal,
    emaFast: emaSeries(closes, emaFastPeriod),
    emaSlow: emaSeries(closes, emaSlowPeriod),
    atr: atrSeries(highs, lows, closes, atrPeriod),
    volumeZ: volumeZSeries(volumes, volumePeriod),
  }
}

function indicatorWarmupBars(params: StrategyParams): number {
  const rsiPeriod = params.rsiPeriod ?? 6
  const macdSlow = params.macdSlow ?? 26
  const macdSignal = params.macdSignal ?? 9
  const emaSlow = params.emaSlow ?? 50
  const atrPeriod = params.atrPeriod ?? 14
  const volumePeriod = params.volumePeriod ?? 20
  return Math.max(rsiPeriod + 2, macdSlow + macdSignal + 2, emaSlow + 2, atrPeriod + 2, volumePeriod + 2)
}

function passesIndicatorFilters(params: StrategyParams, index: number, bar: MarketBar, ctx: IndicatorContext): boolean {
  if (params.volumeMinZ !== undefined) {
    const vz = ctx.volumeZ[index]
    if (!Number.isFinite(vz) || vz < params.volumeMinZ) return false
  }
  if (params.atrMaxPct !== undefined) {
    const atr = ctx.atr[index]
    if (!Number.isFinite(atr) || bar.c <= 0 || (atr / bar.c) * 100 > params.atrMaxPct) return false
  }
  return true
}

function indicatorSignalFor(
  params: StrategyParams,
  closes: number[],
  index: number,
  bar: MarketBar,
  ctx: IndicatorContext,
): number {
  if (!passesIndicatorFilters(params, index, bar, ctx)) return 0
  const mode = params.indicatorMode ?? "rsi_macd_combo"
  const rsi = ctx.rsi[index]
  const macd = ctx.macd[index]
  const signal = ctx.macdSignal[index]
  const fast = ctx.emaFast[index]
  const slow = ctx.emaSlow[index]

  if (mode === "momentum_filtered") {
    const z = momentumZ(closes, params.lookback)
    const fw = params.fundingWeight ?? 0.4
    const score = (1 - fw) * Math.max(-1, Math.min(1, z / 2)) + fw * fundingScore(bar.funding)
    const overbought = params.rsiOverbought ?? 70
    const oversold = params.rsiOversold ?? 30
    const macdLongOk = !params.requireMacd || (Number.isFinite(macd) && Number.isFinite(signal) && macd > signal)
    const macdShortOk = !params.requireMacd || (Number.isFinite(macd) && Number.isFinite(signal) && macd < signal)
    const trendLongOk = !params.useTrendFilter || (Number.isFinite(fast) && Number.isFinite(slow) && fast > slow)
    const trendShortOk = !params.useTrendFilter || (Number.isFinite(fast) && Number.isFinite(slow) && fast < slow)
    const longOk = Number.isFinite(rsi) && rsi < overbought && macdLongOk && trendLongOk
    const shortOk = Number.isFinite(rsi) && rsi > oversold && macdShortOk && trendShortOk
    if (score >= params.entry && longOk) return 1
    if (score <= -params.entry && shortOk) return -1
    return 0
  }

  if (mode === "rsi_reversion") {
    if (!Number.isFinite(rsi)) return 0
    if (rsi <= (params.rsiOversold ?? 30)) return 1
    if (rsi >= (params.rsiOverbought ?? 70)) return -1
    return 0
  }
  if (mode === "macd_trend") {
    if (!Number.isFinite(macd) || !Number.isFinite(signal)) return 0
    if (macd > signal && macd > 0) return 1
    if (macd < signal && macd < 0) return -1
    return 0
  }
  if (mode === "ema_trend") {
    if (!Number.isFinite(fast) || !Number.isFinite(slow) || slow <= 0) return 0
    const spread = fast / slow - 1
    const entry = params.entry > 0 ? params.entry : 0.001
    if (spread >= entry) return 1
    if (spread <= -entry) return -1
    return 0
  }
  // rsi_macd_combo: oversold/overbought RSI confirmed by MACD direction
  if (!Number.isFinite(rsi) || !Number.isFinite(macd) || !Number.isFinite(signal)) return 0
  const oversold = params.rsiOversold ?? 45
  const overbought = params.rsiOverbought ?? 55
  if (rsi <= oversold && macd > signal) return 1
  if (rsi >= overbought && macd < signal) return -1
  return 0
}

function indicatorExitSignal(
  params: StrategyParams,
  closes: number[],
  index: number,
  bar: MarketBar,
  ctx: IndicatorContext,
  side: 1 | -1,
): boolean {
  const mode = params.indicatorMode ?? "rsi_macd_combo"
  const rsi = ctx.rsi[index]
  const macd = ctx.macd[index]
  const signal = ctx.macdSignal[index]
  if (mode === "momentum_filtered") {
    const z = momentumZ(closes, params.lookback)
    const fw = params.fundingWeight ?? 0.4
    const score = (1 - fw) * Math.max(-1, Math.min(1, z / 2)) + fw * fundingScore(bar.funding)
    if (Math.abs(score) < params.exit) return true
    if (params.requireMacd && Number.isFinite(macd) && Number.isFinite(signal)) {
      if (side === 1 && macd < signal) return true
      if (side === -1 && macd > signal) return true
    }
    return false
  }
  if (mode === "rsi_reversion") {
    if (!Number.isFinite(rsi)) return true
    const mid = params.rsiExit ?? 50
    return side === 1 ? rsi >= mid : rsi <= mid
  }
  if (mode === "macd_trend") {
    if (!Number.isFinite(macd) || !Number.isFinite(signal)) return false
    return side === 1 ? macd < signal : macd > signal
  }
  if (mode === "ema_trend") {
    const fast = ctx.emaFast[index]
    const slow = ctx.emaSlow[index]
    if (!Number.isFinite(fast) || !Number.isFinite(slow) || slow <= 0) return false
    const spread = fast / slow - 1
    const exit = params.exit >= 0 ? params.exit : 0
    return side === 1 ? spread <= exit : spread >= -exit
  }
  if (!Number.isFinite(rsi) || !Number.isFinite(macd) || !Number.isFinite(signal)) return false
  const mid = params.rsiExit ?? 50
  // Long exits when RSI returns above midline or MACD rolls below signal;
  // short exits on the opposite conditions.
  return side === 1
    ? rsi >= mid || macd < signal
    : rsi <= mid || macd > signal
}

function signalFor(
  family: StrategyFamily,
  params: StrategyParams,
  closes: number[],
  index: number,
  bar: MarketBar,
  indicatorContext?: IndicatorContext,
  liquidationZ?: number[],
): number {
  if (family === "liquidation_fade") {
    const z = liquidationZ?.[index]
    if (z === undefined || !Number.isFinite(z)) return 0
    if (z >= params.entry) return 1
    if (z <= -params.entry) return -1
    return 0
  }
  if (family === "indicator") {
    return indicatorContext ? indicatorSignalFor(params, closes, index, bar, indicatorContext) : 0
  }
  if (family === "trend") {
    const spread = trendSpread(closes, index, params.lookback)
    if (spread === null) return 0
    if (spread >= params.entry) return 1
    if (spread <= -params.entry) return -1
    return 0
  }

  if (family === "breakout") {
    const channel = priorChannel(closes, index, params.lookback)
    if (!channel) return 0
    const close = closes[index]
    if (close > channel.high) return 1
    if (close < channel.low) return -1
    return 0
  }

  const z = momentumZ(closes.slice(0, index + 1), params.lookback)
  if (family === "momentum") {
    const fw = params.fundingWeight ?? 0
    const score = (1 - fw) * Math.max(-1, Math.min(1, z / 2)) + fw * fundingScore(bar.funding)
    if (score >= params.entry) return 1
    if (score <= -params.entry) return -1
    return 0
  }
  if (family === "mean_reversion") {
    if (!chopFilterAllows(params, closes, index)) return 0
    if (z <= -params.entry) return 1
    if (z >= params.entry) return -1
    return 0
  }
  if (bar.funding >= params.entry) return -1
  if (bar.funding <= -params.entry) return 1
  return 0
}

function exitSignal(
  family: StrategyFamily,
  params: StrategyParams,
  closes: number[],
  index: number,
  bar: MarketBar,
  indicatorContext?: IndicatorContext,
  side: 1 | -1 = 1,
  liquidationZ?: number[],
): boolean {
  if (family === "liquidation_fade") {
    const z = liquidationZ?.[index]
    if (z === undefined || !Number.isFinite(z)) return true
    return Math.abs(z) < params.exit
  }
  if (family === "indicator") {
    return indicatorContext ? indicatorExitSignal(params, closes, index, bar, indicatorContext, side) : false
  }
  if (family === "funding_carry") return Math.abs(bar.funding) < params.exit
  if (family === "trend") {
    const spread = trendSpread(closes, index, params.lookback)
    return spread === null || Math.abs(spread) < params.exit
  }
  if (family === "breakout") {
    const channel = priorChannel(closes, index, params.lookback)
    if (!channel) return false
    const close = closes[index]
    return close >= channel.low && close <= channel.high
  }
  const z = momentumZ(closes.slice(0, index + 1), params.lookback)
  if (family === "momentum") {
    const fw = params.fundingWeight ?? 0
    const score = (1 - fw) * Math.max(-1, Math.min(1, z / 2)) + fw * fundingScore(bar.funding)
    return Math.abs(score) < params.exit
  }
  if (!chopFilterAllows(params, closes, index)) return true
  return Math.abs(z) < params.exit
}

function sharpe(equity: number[]): number {
  if (equity.length < 3) return 0
  const returns: number[] = []
  for (let i = 1; i < equity.length; i += 1) {
    if (equity[i - 1] > 0) returns.push(equity[i] / equity[i - 1] - 1)
  }
  if (returns.length < 2) return 0
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length
  const variance = returns.reduce((a, b) => a + (b - mean) ** 2, 0) / returns.length
  const std = Math.sqrt(variance)
  if (std < 1e-12) return 0
  return (mean / std) * Math.sqrt(HOURS_PER_YEAR)
}

/**
 * Deterministic long/short backtest. Signals are computed on a closed bar and
 * filled at the next bar open; stops/takes are checked on the current bar's
 * high/low. Funding is charged hourly on the open notional.
 */
export function backtestBars(
  bars: MarketBar[],
  family: StrategyFamily,
  params: StrategyParams,
  options: BacktestOptions = {},
): BacktestResult {
  const indicatorContext = family === "indicator" ? buildIndicatorContext(bars, params) : undefined
  const liquidationZ = family === "liquidation_fade" ? buildLiquidationZ(bars, params.lookback) : undefined
  const requiredIndicatorBars = family === "indicator" ? indicatorWarmupBars(params) : 0
  const startIndex = Math.min(
    Math.max(params.lookback + 2, requiredIndicatorBars, Math.floor(options.warmupBars ?? 0)),
    Math.max(0, bars.length - 1),
  )
  const initialEquity =
    typeof options.initialEquityUsd === "number" &&
    Number.isFinite(options.initialEquityUsd) &&
    options.initialEquityUsd > 0
      ? options.initialEquityUsd
      : INITIAL_EQUITY
  let realizedEquity = initialEquity
  let equity = initialEquity
  let peak = equity
  let worstDrawdown = 0
  let position: { side: 1 | -1; entryPx: number; notional: number } | null = null
  let pendingSide: 1 | -1 | null = null
  let feesUsd = 0
  let fundingUsd = 0
  let lastExitIndex = -Infinity
  const tradeReturns: number[] = []
  const equityCurve: number[] = [equity]
  const metricsStart = Math.max(0, Math.floor(options.metricsStartIndex ?? 0))
  const closes: number[] = []
  const feeRate = options.feeRate ?? FEE_RATE
  const baseSlippageRate = options.slippageRate ?? SLIPPAGE_RATE
  const impactBpsPerPctVolume = options.impactBpsPerPctVolume ?? 0
  const volTargetPct = options.volTargetPct
  const volLookback = Math.max(10, Math.round(options.volLookback ?? 168))
  const drawdownThrottlePct = options.drawdownThrottlePct
  const drawdownThrottleScale = Math.max(0.05, Math.min(1, options.drawdownThrottleScale ?? 0.5))
  const annualizedVol = new Array<number>(bars.length).fill(NaN)
  if (volTargetPct !== undefined && volTargetPct > 0) {
    const logReturns = bars.map((bar, i) => (i === 0 || bars[i - 1].c <= 0 ? NaN : Math.log(bar.c / bars[i - 1].c)))
    for (let i = volLookback; i < bars.length; i += 1) {
      let sum = 0
      let count = 0
      for (let j = i - volLookback + 1; j <= i; j += 1) {
        if (Number.isFinite(logReturns[j])) {
          sum += logReturns[j]
          count += 1
        }
      }
      if (count < Math.floor(volLookback * 0.8)) continue
      const mean = sum / count
      let variance = 0
      for (let j = i - volLookback + 1; j <= i; j += 1) {
        if (Number.isFinite(logReturns[j])) variance += (logReturns[j] - mean) ** 2
      }
      annualizedVol[i] = Math.sqrt(variance / count) * Math.sqrt(HOURS_PER_YEAR) * 100
    }
  }
  const entryScale = (barIndex: number): number => {
    let scale = 1
    if (volTargetPct !== undefined && volTargetPct > 0) {
      const vol = barIndex > 0 ? annualizedVol[barIndex - 1] : NaN
      if (Number.isFinite(vol) && vol > 0) {
        scale *= Math.min(1, Math.max(0.1, volTargetPct / vol))
      }
    }
    if (drawdownThrottlePct !== undefined && peak > 0) {
      const currentDrawdown = ((peak - equity) / peak) * 100
      if (currentDrawdown >= drawdownThrottlePct) scale *= drawdownThrottleScale
    }
    return scale
  }
  const slippageFor = (notional: number, bar: MarketBar): number => {
    if (impactBpsPerPctVolume <= 0) return baseSlippageRate
    const barNotional = Math.max(bar.v * bar.c, 1)
    const participationPct = (notional / barNotional) * 100
    const impact = (impactBpsPerPctVolume * participationPct) / 10_000
    return Math.min(0.05, baseSlippageRate + impact)
  }

  const markEquity = (value: number) => {
    equity = value
    if (equity > peak) peak = equity
    const drawdown = peak > 0 ? ((peak - equity) / peak) * 100 : 0
    if (drawdown > worstDrawdown) worstDrawdown = drawdown
  }

  const closePosition = (rawExitPx: number, exitIndex = -1, slippageRate = baseSlippageRate) => {
    if (!position) return
    const exitPx =
      position.side === 1
        ? rawExitPx * (1 - slippageRate)
        : rawExitPx * (1 + slippageRate)
    const pnl =
      position.side === 1
        ? position.notional * (exitPx / position.entryPx - 1)
        : position.notional * (1 - exitPx / position.entryPx)
    const fee = position.notional * feeRate
    feesUsd += fee
    realizedEquity += pnl - fee
    tradeReturns.push(pnl - fee)
    position = null
    lastExitIndex = exitIndex
  }

  for (let i = 0; i < bars.length; i += 1) {
    const bar = bars[i]
    closes.push(bar.c)

    if (i < startIndex) {
      equityCurve.push(equity)
      continue
    }

    if (!position && pendingSide) {
      const notional = realizedEquity * entryScale(i)
      const slippageRate = slippageFor(notional, bar)
      const entryPx =
        pendingSide === 1 ? bar.o * (1 + slippageRate) : bar.o * (1 - slippageRate)
      const fee = notional * feeRate
      feesUsd += fee
      realizedEquity -= fee
      position = { side: pendingSide, entryPx, notional }
      pendingSide = null
    }

    if (position) {
      const fundingDelta = -position.side * position.notional * bar.funding
      fundingUsd += fundingDelta
      realizedEquity += fundingDelta

      const stopPx =
        position.side === 1
          ? position.entryPx * (1 - params.stopLossPct)
          : position.entryPx * (1 + params.stopLossPct)
      const takePx =
        position.side === 1
          ? position.entryPx * (1 + params.takeProfitPct)
          : position.entryPx * (1 - params.takeProfitPct)

      let exitPx: number | null = null
      if (position.side === 1) {
        if (bar.l <= stopPx) exitPx = stopPx
        else if (bar.h >= takePx) exitPx = takePx
      } else if (bar.h >= stopPx) {
        exitPx = stopPx
      } else if (bar.l <= takePx) {
        exitPx = takePx
      }

      if (
        exitPx === null &&
        exitSignal(family, params, closes, i, bar, indicatorContext, position.side, liquidationZ)
      ) {
        exitPx = bar.c
      }

      if (exitPx !== null) {
        closePosition(exitPx, i, slippageFor(position.notional, bar))
      }
    }

    const cooldown = params.cooldownBars ?? 0
    if (!position && !pendingSide && i - lastExitIndex >= cooldown) {
      const side = signalFor(family, params, closes, i, bar, indicatorContext, liquidationZ)
      if (side !== 0) pendingSide = side as 1 | -1
    }

    // Mark-to-market open positions every bar so drawdown/Sharpe are not
    // distorted by realized-only accounting on long-held trades.
    if (position) {
      const unrealized =
        position.side === 1
          ? position.notional * (bar.c / position.entryPx - 1)
          : position.notional * (1 - bar.c / position.entryPx)
      markEquity(realizedEquity + unrealized)
    } else {
      markEquity(realizedEquity)
    }
    equityCurve.push(equity)
  }

  if (position) {
    const lastBar = bars[bars.length - 1]
    closePosition(
      lastBar?.c ?? 0,
      bars.length - 1,
      lastBar ? slippageFor(position.notional, lastBar) : baseSlippageRate,
    )
    markEquity(realizedEquity)
    if (equityCurve.length > 0) equityCurve[equityCurve.length - 1] = equity
  }
  if (equityCurve.length === 0) equityCurve.push(equity)

  const first = bars[startIndex]?.c ?? 0
  const last = bars[bars.length - 1]?.c ?? 0
  const buyHoldPct = first > 0 ? ((last / first) - 1) * 100 : 0
  const wins = tradeReturns.filter((pnl) => pnl > 0).length

  return {
    returnPct: round(((equity / initialEquity) - 1) * 100),
    buyHoldPct: round(buyHoldPct),
    maxDrawdownPct: round(worstDrawdown),
    sharpe: round(sharpe(equityCurve.slice(metricsStart)), 3),
    trades: tradeReturns.length,
    winRate: tradeReturns.length ? round((wins / tradeReturns.length) * 100, 1) : 0,
    feesUsd: round(feesUsd),
    fundingUsd: round(fundingUsd),
    equity: equityCurve,
  }
}

interface CrossPosition {
  coin: string
  side: 1 | -1
  notional: number
  entry: number
  last: number
}

/**
 * Long the top-N cross-sectional momentum coins, short the bottom-N, equal
 * notional per leg, rebalanced every N bars. Used by the validation-only
 * cross-sectional family; the single-asset runtime does not support it yet.
 */
export function backtestCrossSectional(
  series: MarketSeries[],
  params: StrategyParams,
): AggregateMetrics {
  const lookback = Math.max(2, Math.round(params.lookback))
  const rebalanceBars = Math.max(1, Math.round(params.rebalanceBars ?? 12))
  const topN = Math.max(1, Math.round(params.topN ?? 1))
  const mode = params.crossSectionalMode ?? "momentum"

  const timeMaps = series.map((coin) => new Map(coin.bars.map((bar) => [bar.t, bar])))
  const times = series[0].bars
    .map((bar) => bar.t)
    .filter((time) => timeMaps.every((map) => map.has(time)))
    .sort((a, b) => a - b)
  if (times.length < lookback + 2) {
    return {
      returnPct: 0,
      buyHoldPct: 0,
      maxDrawdownPct: 0,
      sharpe: 0,
      trades: 0,
      winRate: 0,
      feesUsd: 0,
      fundingUsd: 0,
      coins: series.length,
    }
  }

  const closesByCoin = timeMaps.map((map) => times.map((time) => map.get(time)!.c))
  let equity = INITIAL_EQUITY
  let peak = equity
  let worstDrawdown = 0
  let feesUsd = 0
  const equityCurve: number[] = [equity]
  const tradeReturns: number[] = []
  let positions: CrossPosition[] = []

  for (let index = 0; index < times.length; index += 1) {
    if (index < lookback) {
      equityCurve.push(equity)
      continue
    }

    // Mark existing positions to this bar.
    for (const position of positions) {
      const coinIndex = series.findIndex((coin) => coin.coin === position.coin)
      const price = closesByCoin[coinIndex][index]
      equity += position.side * position.notional * (price / position.last - 1)
      position.last = price
    }

    const shouldRebalance =
      positions.length === 0 || (index - lookback) % rebalanceBars === 0
    if (shouldRebalance) {
      // Close all legs at the current close; entry fees were already charged.
      for (const position of positions) {
        const coinIndex = series.findIndex((coin) => coin.coin === position.coin)
        const price = closesByCoin[coinIndex][index]
        const legPnl = position.side * position.notional * (price / position.entry - 1)
        const exitFee = position.notional * (FEE_RATE + SLIPPAGE_RATE)
        feesUsd += exitFee
        equity -= exitFee
        tradeReturns.push(legPnl - exitFee)
      }
      positions = []

      const ranked = series
        .map((coin, coinIndex) => ({
          coin: coin.coin,
          value:
            closesByCoin[coinIndex][index] / closesByCoin[coinIndex][index - lookback] - 1,
        }))
        .sort((a, b) => b.value - a.value)
      if (mode === "mean_reversion") ranked.reverse()

      const legs = Math.min(topN, Math.floor(ranked.length / 2))
      if (legs > 0) {
        const notional = equity / (legs * 2)
        for (let leg = 0; leg < legs; leg += 1) {
          const long = ranked[leg]
          const short = ranked[ranked.length - 1 - leg]
          for (const [coin, side] of [
            [long.coin, 1] as const,
            [short.coin, -1] as const,
          ]) {
            const coinIndex = series.findIndex((item) => item.coin === coin)
            const price = closesByCoin[coinIndex][index]
            const entry = side === 1 ? price * (1 + SLIPPAGE_RATE) : price * (1 - SLIPPAGE_RATE)
            const fee = notional * (FEE_RATE + SLIPPAGE_RATE)
            feesUsd += fee
            equity -= fee
            positions.push({
              coin,
              side,
              notional,
              entry,
              last: price,
            })
          }
        }
      }
    }

    peak = Math.max(peak, equity)
    worstDrawdown = Math.max(worstDrawdown, ((peak - equity) / peak) * 100)
    equityCurve.push(equity)
  }

  // Close remaining legs at the last close for the trade sample.
  for (const position of positions) {
    const coinIndex = series.findIndex((coin) => coin.coin === position.coin)
    const price = closesByCoin[coinIndex][closesByCoin[coinIndex].length - 1]
    tradeReturns.push(position.side * position.notional * (price / position.entry - 1))
  }

  const returns: number[] = []
  for (let index = 1; index < equityCurve.length; index += 1) {
    if (equityCurve[index - 1] > 0) returns.push(equityCurve[index] / equityCurve[index - 1] - 1)
  }
  const mean = returns.length ? returns.reduce((a, b) => a + b, 0) / returns.length : 0
  const variance = returns.length
    ? returns.reduce((a, b) => a + (b - mean) ** 2, 0) / returns.length
    : 0
  const std = Math.sqrt(variance)
  const wins = tradeReturns.filter((pnl) => pnl > 0).length
  const buyHold =
    series.reduce((sum, coin) => {
      const bars = coin.bars.filter((bar) => bar.t >= times[0] && bar.t <= times[times.length - 1])
      return sum + (bars[bars.length - 1].c / bars[0].c - 1) * 100
    }, 0) / series.length

  return {
    returnPct: round((equity / INITIAL_EQUITY - 1) * 100),
    buyHoldPct: round(buyHold),
    maxDrawdownPct: round(worstDrawdown),
    sharpe: std > 0 ? round((mean / std) * Math.sqrt(12 * 365), 3) : 0,
    trades: tradeReturns.length,
    winRate: tradeReturns.length ? round((wins / tradeReturns.length) * 100, 1) : 0,
    feesUsd: round(feesUsd),
    fundingUsd: 0,
    coins: series.length,
  }
}

export interface AggregateMetrics extends BacktestMetrics {
  coins: number
}

export function aggregateResults(results: BacktestResult[]): AggregateMetrics {
  if (results.length === 0) {
    return {
      returnPct: 0,
      buyHoldPct: 0,
      maxDrawdownPct: 0,
      sharpe: 0,
      trades: 0,
      winRate: 0,
      feesUsd: 0,
      fundingUsd: 0,
      coins: 0,
    }
  }

  const totalTrades = results.reduce((sum, result) => sum + result.trades, 0)
  const weightedWins = results.reduce((sum, result) => sum + (result.winRate / 100) * result.trades, 0)

  return {
    returnPct: round(results.reduce((sum, result) => sum + result.returnPct, 0) / results.length),
    buyHoldPct: round(results.reduce((sum, result) => sum + result.buyHoldPct, 0) / results.length),
    maxDrawdownPct: round(Math.max(...results.map((result) => result.maxDrawdownPct))),
    sharpe: round(results.reduce((sum, result) => sum + result.sharpe, 0) / results.length, 3),
    trades: totalTrades,
    winRate: totalTrades ? round((weightedWins / totalTrades) * 100, 1) : 0,
    feesUsd: round(results.reduce((sum, result) => sum + result.feesUsd, 0)),
    fundingUsd: round(results.reduce((sum, result) => sum + result.fundingUsd, 0)),
    coins: results.length,
  }
}

export function scoreAggregate(
  full: AggregateMetrics,
  windows: AggregateMetrics[],
): { score: number; passed: boolean; positiveWindows: number } {
  const positiveWindows = windows.filter((window) => window.returnPct > 0).length
  const outOfSample = windows[windows.length - 1]
  const score =
    full.sharpe * 0.8 +
    full.returnPct / 10 +
    positiveWindows * 0.2 -
    full.maxDrawdownPct / 20

  // The last window is the out-of-sample check. A strategy must make money
  // overall AND in the most recent regime, not just in one historical pocket.
  const passed =
    full.returnPct > 0 &&
    full.sharpe > 0 &&
    full.trades >= 20 &&
    full.maxDrawdownPct <= 20 &&
    (outOfSample?.returnPct ?? 0) > 0

  return { score: round(score, 3), passed, positiveWindows }
}
