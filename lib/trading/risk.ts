/**
 * Risk engine — parameterized guardrails for the paper trading agent.
 *
 * Layers:
 *   1. Universe filters (volume, price sanity)
 *   2. Position sizing (fraction of equity, min notional)
 *   3. Per-trade exits (take profit / stop loss / signal fade)
 *   4. Daily circuit breakers (stop new entries, kill all)
 *   5. Cost model (fees + slippage on every fill, hourly funding on open notional)
 */

export interface RiskConfig {
  maxPositions: number
  positionPct: number // fraction of trading wallet equity per position
  minNotionalUsd: number
  minVolumeUsd: number // 24h volume filter
  entryThreshold: number // |score| required to enter
  exitFadeThreshold: number // |score| below which an open position is closed (opposite sign)
  takeProfitPct: number
  stopLossPct: number
  dailyLossStopPct: number // stop new entries for the day
  dailyLossKillPct: number // close everything
  feeRate: number // taker fee
  slippageRate: number
  leverage: number
  /**
   * "auto"   — the agent opens positions by itself (default).
   * "manual" — when a signal fires the agent holds a pending trade and waits
   *            for the user to approve or reject it. Nothing is ever placed
   *            without the user's explicit confirmation in this mode.
   */
  approvalMode: "auto" | "manual"
}

export const DEFAULT_RISK: RiskConfig = {
  maxPositions: 3,
  positionPct: 0.15,
  minNotionalUsd: 20,
  minVolumeUsd: 1_000_000,
  entryThreshold: 0.45,
  exitFadeThreshold: 0.3,
  takeProfitPct: 0.30,
  stopLossPct: 0.15,
  dailyLossStopPct: 0.05,
  dailyLossKillPct: 0.08,
  // Same cost model as the walk-forward validation (lib/strategies/backtest.ts:
  // FEE_RATE 0.00045 + SLIPPAGE_RATE 0.0005 per side + hourly funding). A paper
  // seat must not be scored on cheaper assumptions than the validation that
  // decides whether it may go live.
  feeRate: 0.00045,
  slippageRate: 0.0005,
  leverage: 2,
  approvalMode: "auto",
}

export interface RiskSnapshot {
  todayLossPct: number
  stopNewEntries: boolean
  killAll: boolean
}

export function dailyRisk(todayStartEquity: number, currentEquity: number, cfg: RiskConfig): RiskSnapshot {
  const todayLossPct = todayStartEquity > 0 ? (todayStartEquity - currentEquity) / todayStartEquity : 0
  return {
    todayLossPct,
    stopNewEntries: todayLossPct >= cfg.dailyLossStopPct,
    killAll: todayLossPct >= cfg.dailyLossKillPct,
  }
}

/** USD notional to allocate for a new position. */
export function positionNotional(equityUsd: number, cfg: RiskConfig): number {
  return Math.max(cfg.minNotionalUsd, equityUsd * cfg.positionPct)
}

/** Mark price adjusted for slippage, in the direction the fill would hurt us. */
export function slippedPrice(markPx: number, side: "long" | "short", cfg: RiskConfig): number {
  return side === "long" ? markPx * (1 + cfg.slippageRate) : markPx * (1 - cfg.slippageRate)
}

/** Round-trip cost in USD for a given notional (fee on entry + fee on exit). */
export function roundTripCostUsd(notional: number, cfg: RiskConfig): number {
  return notional * cfg.feeRate * 2
}

/** Hourly funding rate from venue context (e.g. "0.0000125" → 0.0000125/h = 0.00125%/h). */
export function hourlyFundingRate(raw: string | number | null | undefined): number {
  const rate = typeof raw === "number" ? raw : parseFloat(String(raw ?? ""))
  return Number.isFinite(rate) && rate !== 0 ? rate : 0
}

/**
 * Funding PnL for holding `notionalUsd` for `hours` whole hours at `hourlyRate`.
 * Positive funding → longs pay shorts. Matches the backtest formula
 * (`-side * notional * funding` per bar) so paper seats and validation charge
 * the same carry. Returns the signed USD delta (negative = cost).
 */
export function fundingAccrualUsd(input: {
  side: "long" | "short"
  notionalUsd: number
  hourlyRate: number
  hours: number
}): number {
  if (!Number.isFinite(input.notionalUsd) || input.notionalUsd <= 0) return 0
  if (!Number.isFinite(input.hourlyRate) || input.hourlyRate === 0) return 0
  if (!Number.isFinite(input.hours) || input.hours <= 0) return 0
  const dir = input.side === "long" ? 1 : -1
  return -dir * input.notionalUsd * input.hourlyRate * input.hours
}

export function passesUniverseFilters(volumeUsd: number, markPx: number, cfg: RiskConfig): boolean {
  return volumeUsd >= cfg.minVolumeUsd && markPx > 0 && Number.isFinite(markPx)
}
