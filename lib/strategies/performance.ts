/**
 * Canonical strategy performance metrics.
 *
 * Pure functions over closed trades + an equity series. Every surface (strategy
 * profile, leaderboard, competition, track record, exports) should call this
 * module so a strategy cannot show two different Sharpe / drawdown numbers.
 *
 * Conventions:
 *  - TradeRecord.pnl is already net of entry/exit fees and hourly funding; fees
 *    are reported separately and never subtracted twice.
 *  - Windows are independent trailing windows ending at `now`.
 *  - Sharpe uses daily closes of the equity series, excess over a 0 risk-free
 *    rate, annualized with sqrt(365) (crypto trades every day).
 *  - MDD is peak-to-trough on the equity series, as a positive percentage.
 *  - Calmar annualizes the window ROI over the observed curve duration and
 *    divides by MDD. It is null when MDD is zero or equity is missing.
 *  - Confidence = trades / (trades + 50); lowSample is trades < 20.
 */

export const PERFORMANCE_WINDOWS = ["7d", "30d", "90d", "180d", "all"] as const
export type PerformanceWindow = (typeof PERFORMANCE_WINDOWS)[number]

export const WINDOW_DAYS: Record<Exclude<PerformanceWindow, "all">, number> = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
  "180d": 180,
}

export const CONFIDENCE_K = 50
export const LOW_SAMPLE_TRADES = 20
export const MIN_RANKED_TRADES = 5
export const DAY_MS = 86_400_000

export const PERFORMANCE_METHODOLOGY =
  "Net PnL sums closed TradeRecord.pnl (already net of fees and funding). Sharpe = mean/std of daily equity returns × sqrt(365), risk-free = 0. MDD = peak-to-trough on the equity curve. Calmar = annualized ROI / MDD. Confidence = trades/(trades+50). Windows are computed independently; past performance does not guarantee future results."

export interface PerformanceTrade {
  id?: string
  pnl: number | null | undefined
  fees?: number | null
  openedAt: Date | string
  closedAt?: Date | string | null
}

export interface EquityPointInput {
  t: Date | string
  v: number
}

export interface PerformanceInput {
  trades: readonly PerformanceTrade[]
  /** Optional equity snapshots; accepts the TradingState `{ t, v }` shape. */
  equity?: readonly EquityPointInput[]
  /** Starting budget used to build a realized-equity curve when no snapshots exist. */
  startingEquity?: number | null
  window: PerformanceWindow
  now?: Date | string | number
  /** Annual risk-free rate as a decimal (default 0). */
  riskFreeRate?: number
}

export type PerformanceEquitySource = "snapshot" | "realized_trades" | "none"

export interface PerformanceMetrics {
  window: PerformanceWindow
  windowStart: string | null
  windowEnd: string
  startingEquity: number | null
  endingEquity: number | null
  netPnl: number
  fees: number
  roiPct: number | null
  maxDrawdownPct: number
  sharpe: number | null
  winRate: number
  profitFactor: number | null
  calmar: number | null
  riskAdjustedScore: number | null
  trades: number
  wins: number
  losses: number
  breakeven: number
  grossProfit: number
  grossLoss: number
  avgWin: number | null
  avgLoss: number | null
  avgHoldingHours: number | null
  monthlyConsistency: number | null
  confidence: number
  lowSample: boolean
  equitySource: PerformanceEquitySource
}

type NormalizedTrade = {
  pnl: number
  fees: number
  openedMs: number | null
  closedMs: number
}

type CurvePoint = { tMs: number; v: number }

function round(value: number, digits = 2): number {
  if (!Number.isFinite(value)) return 0
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function roundNullable(value: number | null, digits = 2): number | null {
  return value === null || !Number.isFinite(value) ? null : round(value, digits)
}

function toMs(value: Date | string | number | null | undefined): number | null {
  if (value === null || value === undefined) return null
  const ms = value instanceof Date ? value.getTime() : new Date(value).getTime()
  return Number.isFinite(ms) ? ms : null
}

function cutoffFor(window: PerformanceWindow, nowMs: number): number {
  if (window === "all") return -Infinity
  return nowMs - WINDOW_DAYS[window] * DAY_MS
}

function normalizeTrades(
  trades: readonly PerformanceTrade[],
  cutoffMs: number,
  nowMs: number,
): NormalizedTrade[] {
  const result: NormalizedTrade[] = []
  for (const trade of trades) {
    const pnl = Number(trade.pnl)
    if (trade.pnl === null || trade.pnl === undefined || !Number.isFinite(pnl)) continue
    const closedMs = toMs(trade.closedAt ?? trade.openedAt)
    if (closedMs === null || closedMs > nowMs || closedMs < cutoffMs) continue
    const fee = Number(trade.fees)
    result.push({
      pnl,
      fees: Number.isFinite(fee) ? fee : 0,
      openedMs: toMs(trade.openedAt),
      closedMs,
    })
  }
  return result.sort((a, b) => a.closedMs - b.closedMs)
}

function normalizeEquityPoints(
  equity: readonly EquityPointInput[] | undefined,
  nowMs: number,
): CurvePoint[] {
  if (!Array.isArray(equity)) return []
  const points: CurvePoint[] = []
  for (const point of equity) {
    const tMs = toMs(point.t)
    const v = Number(point.v)
    if (tMs === null || tMs > nowMs || !Number.isFinite(v)) continue
    points.push({ tMs, v })
  }
  return points.sort((a, b) => a.tMs - b.tMs)
}

function snapshotCurve(points: CurvePoint[], cutoffMs: number, nowMs: number): CurvePoint[] {
  if (!points.length) return []
  if (!Number.isFinite(cutoffMs)) {
    return points.filter((point) => point.tMs <= nowMs)
  }

  // Start from the last snapshot at or before the window cutoff so the window
  // return is measured from a real equity level rather than the first intraday
  // point. If history does not reach back that far, use the earliest snapshot
  // available inside the window.
  let baseline: CurvePoint | null = null
  for (const point of points) {
    if (point.tMs <= cutoffMs) baseline = point
    else break
  }
  if (baseline) {
    return [baseline, ...points.filter((point) => point.tMs > baseline!.tMs && point.tMs <= nowMs)]
  }
  return points.filter((point) => point.tMs >= cutoffMs && point.tMs <= nowMs)
}

function realizedCurve(
  trades: NormalizedTrade[],
  startingEquity: number,
  cutoffMs: number,
  nowMs: number,
): CurvePoint[] {
  const firstTradeMs = trades.length ? trades[0].closedMs : nowMs
  const baseMs = Number.isFinite(cutoffMs) ? Math.min(cutoffMs, firstTradeMs) : firstTradeMs
  const points: CurvePoint[] = [{ tMs: baseMs, v: startingEquity }]
  let equity = startingEquity
  for (const trade of trades) {
    equity += trade.pnl
    points.push({ tMs: trade.closedMs, v: equity })
  }
  return points
}

export function maxDrawdownPct(points: ReadonlyArray<{ v: number }>): number {
  let peak = 0
  let worst = 0
  for (const point of points) {
    const value = Number(point.v)
    if (!Number.isFinite(value)) continue
    if (value > peak) peak = value
    if (peak > 0) {
      worst = Math.max(worst, ((peak - value) / peak) * 100)
    }
  }
  return worst
}

function dailyReturns(curve: CurvePoint[]): number[] {
  if (curve.length < 2) return []
  const daily = new Map<string, number>()
  for (const point of curve) {
    daily.set(new Date(point.tMs).toISOString().slice(0, 10), point.v)
  }
  const closes = [...daily.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, v]) => v)
  const returns: number[] = []
  for (let i = 1; i < closes.length; i++) {
    if (closes[i - 1] > 0) returns.push((closes[i] - closes[i - 1]) / closes[i - 1])
  }
  return returns
}

export function annualizedSharpeFromCurve(
  curve: CurvePoint[],
  riskFreeRate = 0,
): number | null {
  const returns = dailyReturns(curve)
  if (returns.length < 2) return null
  const avg = returns.reduce((sum, value) => sum + value, 0) / returns.length
  const variance = returns.reduce((sum, value) => sum + (value - avg) ** 2, 0) / returns.length
  const sd = Math.sqrt(variance)
  if (!Number.isFinite(sd) || sd === 0) return null
  const dailyRiskFree = Number.isFinite(riskFreeRate) ? riskFreeRate / 365 : 0
  return ((avg - dailyRiskFree) / sd) * Math.sqrt(365)
}

export function tradeConfidence(tradeCount: number): number {
  if (!Number.isFinite(tradeCount) || tradeCount <= 0) return 0
  return tradeCount / (tradeCount + CONFIDENCE_K)
}

/**
 * Compute one trailing window. Invalid / unfinished trades are ignored; a trade
 * closes at `closedAt` (or `openedAt` if closedAt is absent, for imported rows).
 */
export function computePerformance(input: PerformanceInput): PerformanceMetrics {
  const nowMs = toMs(input.now) ?? Date.now()
  const cutoffMs = cutoffFor(input.window, nowMs)
  const trades = normalizeTrades(input.trades, cutoffMs, nowMs)
  const snapshots = normalizeEquityPoints(input.equity, nowMs)
  const startingEquityInput =
    input.startingEquity !== null && input.startingEquity !== undefined
      ? Number(input.startingEquity)
      : null

  let curve = snapshotCurve(snapshots, cutoffMs, nowMs)
  let equitySource: PerformanceEquitySource = curve.length ? "snapshot" : "none"
  if (!curve.length && startingEquityInput !== null && Number.isFinite(startingEquityInput) && startingEquityInput > 0) {
    curve = realizedCurve(trades, startingEquityInput, cutoffMs, nowMs)
    equitySource = "realized_trades"
  }

  const startingEquity = curve.length ? curve[0].v : null
  const endingEquity = curve.length ? curve[curve.length - 1].v : null
  const roiPct =
    startingEquity !== null && endingEquity !== null && startingEquity > 0
      ? ((endingEquity - startingEquity) / startingEquity) * 100
      : null
  const mdd = curve.length >= 2 ? maxDrawdownPct(curve) : 0
  const sharpe = equitySource === "none" ? null : annualizedSharpeFromCurve(curve, input.riskFreeRate ?? 0)

  let calmar: number | null = null
  if (roiPct !== null && mdd > 0 && curve.length >= 2) {
    const elapsedDays = Math.max(1, (curve[curve.length - 1].tMs - curve[0].tMs) / DAY_MS)
    const annualizedRoiPct = roiPct * (365 / elapsedDays)
    calmar = annualizedRoiPct / mdd
  }

  const netPnl = trades.reduce((sum, trade) => sum + trade.pnl, 0)
  const fees = trades.reduce((sum, trade) => sum + trade.fees, 0)
  const wins = trades.filter((trade) => trade.pnl > 0)
  const losses = trades.filter((trade) => trade.pnl < 0)
  const breakeven = trades.filter((trade) => trade.pnl === 0)
  const grossProfit = wins.reduce((sum, trade) => sum + trade.pnl, 0)
  const grossLoss = Math.abs(losses.reduce((sum, trade) => sum + trade.pnl, 0))
  const tradeCount = trades.length

  const holdings = trades
    .filter(
      (trade) =>
        trade.openedMs !== null &&
        trade.closedMs >= trade.openedMs &&
        trade.closedMs - trade.openedMs > 0,
    )
    .map((trade) => (trade.closedMs - trade.openedMs!) / 3_600_000)
  const avgHoldingHours = holdings.length
    ? holdings.reduce((sum, value) => sum + value, 0) / holdings.length
    : null

  const monthly = new Map<string, number>()
  for (const trade of trades) {
    const key = new Date(trade.closedMs).toISOString().slice(0, 7)
    monthly.set(key, (monthly.get(key) ?? 0) + trade.pnl)
  }
  const monthlyValues = [...monthly.values()]
  const monthlyConsistency = monthlyValues.length
    ? (monthlyValues.filter((value) => value > 0).length / monthlyValues.length) * 100
    : null

  const confidence = tradeConfidence(tradeCount)
  const riskAdjustedScore =
    roiPct !== null && Number.isFinite(roiPct) ? roiPct / Math.max(1, mdd) : null

  return {
    window: input.window,
    windowStart: curve.length
      ? new Date(curve[0].tMs).toISOString()
      : Number.isFinite(cutoffMs)
        ? new Date(cutoffMs).toISOString()
        : null,
    windowEnd: new Date(nowMs).toISOString(),
    startingEquity: roundNullable(startingEquity),
    endingEquity: roundNullable(endingEquity),
    netPnl: round(netPnl),
    fees: round(fees),
    roiPct: roundNullable(roiPct),
    maxDrawdownPct: round(mdd),
    sharpe: roundNullable(sharpe),
    winRate: tradeCount ? round((wins.length / tradeCount) * 100) : 0,
    profitFactor: grossLoss > 0 ? round(grossProfit / grossLoss) : null,
    calmar: roundNullable(calmar),
    riskAdjustedScore: roundNullable(riskAdjustedScore, 3),
    trades: tradeCount,
    wins: wins.length,
    losses: losses.length,
    breakeven: breakeven.length,
    grossProfit: round(grossProfit),
    grossLoss: round(grossLoss),
    avgWin: wins.length ? round(grossProfit / wins.length) : null,
    avgLoss: losses.length ? round(grossLoss / losses.length) : null,
    avgHoldingHours: roundNullable(avgHoldingHours),
    monthlyConsistency: roundNullable(monthlyConsistency),
    confidence: round(confidence, 4),
    lowSample: tradeCount < LOW_SAMPLE_TRADES,
    equitySource,
  }
}

export function computePerformanceWindows(
  input: Omit<PerformanceInput, "window">,
): Record<PerformanceWindow, PerformanceMetrics> {
  return Object.fromEntries(
    PERFORMANCE_WINDOWS.map((window) => [window, computePerformance({ ...input, window })]),
  ) as Record<PerformanceWindow, PerformanceMetrics>
}

export function isPerformanceWindow(value: string | null | undefined): value is PerformanceWindow {
  return !!value && (PERFORMANCE_WINDOWS as readonly string[]).includes(value)
}

export interface PerformanceSeriesPoint {
  t: string
  v: number
}

export interface PerformanceMonthlyPnl {
  month: string
  pnl: number
  trades: number
}

export interface PerformanceSeries {
  window: PerformanceWindow
  windowStart: string | null
  windowEnd: string
  source: PerformanceEquitySource
  points: PerformanceSeriesPoint[]
  monthlyPnl: PerformanceMonthlyPnl[]
  startingEquity: number | null
  endingEquity: number | null
  minEquity: number | null
  maxEquity: number | null
}

export interface PerformanceSeriesInput extends PerformanceInput {
  /** Max points returned for charting (default 80, bounded 8..240). */
  maxPoints?: number
}

function downsampleCurve(curve: CurvePoint[], maxPoints: number): CurvePoint[] {
  if (curve.length <= maxPoints) return curve
  const result: CurvePoint[] = []
  const step = (curve.length - 1) / (maxPoints - 1)
  let lastIndex = -1
  for (let i = 0; i < maxPoints; i += 1) {
    const index = Math.round(i * step)
    if (index === lastIndex) continue
    lastIndex = index
    result.push(curve[index])
  }
  return result
}

/**
 * Chart-ready view of the same equity curve used by computePerformance():
 * downsampled points plus monthly closed-trade PnL. Source precedence matches
 * the metrics engine (snapshots -> realized trade curve -> none).
 */
export function buildPerformanceSeries(input: PerformanceSeriesInput): PerformanceSeries {
  const nowMs = toMs(input.now) ?? Date.now()
  const cutoffMs = cutoffFor(input.window, nowMs)
  const trades = normalizeTrades(input.trades, cutoffMs, nowMs)
  const snapshots = normalizeEquityPoints(input.equity, nowMs)
  const startingEquityInput =
    input.startingEquity !== null && input.startingEquity !== undefined
      ? Number(input.startingEquity)
      : null

  let curve = snapshotCurve(snapshots, cutoffMs, nowMs)
  let source: PerformanceEquitySource = curve.length ? "snapshot" : "none"
  if (
    !curve.length &&
    startingEquityInput !== null &&
    Number.isFinite(startingEquityInput) &&
    startingEquityInput > 0
  ) {
    curve = realizedCurve(trades, startingEquityInput, cutoffMs, nowMs)
    source = "realized_trades"
  }

  const rawMaxPoints = Number(input.maxPoints)
  const maxPoints = Number.isFinite(rawMaxPoints)
    ? Math.min(240, Math.max(8, Math.round(rawMaxPoints)))
    : 80
  const points: PerformanceSeriesPoint[] = downsampleCurve(curve, maxPoints).map((point) => ({
    t: new Date(point.tMs).toISOString(),
    v: round(point.v),
  }))
  const values = curve.map((point) => point.v).filter((value) => Number.isFinite(value))

  const monthly = new Map<string, { pnl: number; trades: number }>()
  for (const trade of trades) {
    const key = new Date(trade.closedMs).toISOString().slice(0, 7)
    const entry = monthly.get(key) ?? { pnl: 0, trades: 0 }
    entry.pnl += trade.pnl
    entry.trades += 1
    monthly.set(key, entry)
  }
  const monthlyPnl: PerformanceMonthlyPnl[] = [...monthly.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, value]) => ({ month, pnl: round(value.pnl), trades: value.trades }))

  return {
    window: input.window,
    windowStart: curve.length
      ? new Date(curve[0].tMs).toISOString()
      : Number.isFinite(cutoffMs)
        ? new Date(cutoffMs).toISOString()
        : null,
    windowEnd: new Date(nowMs).toISOString(),
    source,
    points,
    monthlyPnl,
    startingEquity: curve.length ? round(curve[0].v) : null,
    endingEquity: curve.length ? round(curve[curve.length - 1].v) : null,
    minEquity: values.length ? round(Math.min(...values)) : null,
    maxEquity: values.length ? round(Math.max(...values)) : null,
  }
}
