/**
 * Locked holdout: the last 180 days of the validation window are never used
 * for variant selection or walk-forward scoring. They exist only for a single
 * final confirmation of a fixed (family, params) pair.
 */
import { randomUUID } from "node:crypto"
import type { Prisma } from "@prisma/client"
import {
  aggregateResults,
  backtestBars,
  backtestCrossSectional,
  type AggregateMetrics,
  type StrategyFamily,
  type StrategyParams,
} from "./backtest"
import { loadGateValidationMarket, type MarketSeries } from "./market-data"

export const HOLDOUT_DAYS = 180
export const HOLDOUT_PROTOCOL = "locked-holdout-v1"
const DAY_MS = 86_400_000

export interface HoldoutSplit<T> {
  research: T[]
  holdout: T[]
  cutoffMs: number
}

export function splitHoldout<T extends { t: number }>(
  bars: T[],
  options: { holdoutDays?: number } = {},
): HoldoutSplit<T> | null {
  const holdoutDays = options.holdoutDays ?? HOLDOUT_DAYS
  if (!Array.isArray(bars) || bars.length < 2 || !Number.isFinite(holdoutDays) || holdoutDays <= 0) {
    return null
  }
  const startMs = bars[0].t
  const endMs = bars[bars.length - 1].t
  const cutoffMs = endMs - holdoutDays * DAY_MS
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || cutoffMs <= startMs) return null
  const research = bars.filter((bar) => bar.t < cutoffMs)
  const holdout = bars.filter((bar) => bar.t >= cutoffMs)
  if (research.length === 0 || holdout.length === 0) return null
  return { research, holdout, cutoffMs }
}

export function splitHoldoutSeries(
  series: MarketSeries[],
  options: { holdoutDays?: number } = {},
): { research: MarketSeries[]; holdout: MarketSeries[]; cutoffMs: number } | null {
  const ends = series
    .map((coin) => coin.bars[coin.bars.length - 1]?.t)
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value))
  if (ends.length === 0 || ends.length !== series.length) return null
  const holdoutDays = options.holdoutDays ?? HOLDOUT_DAYS
  if (!Number.isFinite(holdoutDays) || holdoutDays <= 0) return null
  const cutoffMs = Math.max(...ends) - holdoutDays * DAY_MS
  const research: MarketSeries[] = []
  const holdout: MarketSeries[] = []
  for (const coin of series) {
    const researchBars = coin.bars.filter((bar) => bar.t < cutoffMs)
    const holdoutBars = coin.bars.filter((bar) => bar.t >= cutoffMs)
    if (researchBars.length === 0 || holdoutBars.length === 0) return null
    research.push({ coin: coin.coin, bars: researchBars })
    holdout.push({ coin: coin.coin, bars: holdoutBars })
  }
  return { research, holdout, cutoffMs }
}

export interface HoldoutEvaluation {
  family: StrategyFamily
  window: { startMs: number; endMs: number; cutoffMs: number }
  metrics: AggregateMetrics
  passed: boolean
}

/**
 * One-shot holdout confirmation for a fixed parameter set. Pass gates match
 * the walk-forward standard: positive return, Sharpe > 0.5, max drawdown
 * <= 15%, at least 20 trades.
 */
export function evaluateHoldout(input: {
  family: StrategyFamily
  params: StrategyParams
  market: MarketSeries[]
  holdoutDays?: number
}): HoldoutEvaluation | null {
  const split = splitHoldoutSeries(input.market, { holdoutDays: input.holdoutDays })
  if (!split) return null
  const metrics = input.family.startsWith("cross_sectional")
    ? backtestCrossSectional(split.holdout, input.params)
    : aggregateResults(split.holdout.map((coin) => backtestBars(coin.bars, input.family, input.params)))
  const startMs = Math.min(...split.holdout.map((coin) => coin.bars[0].t))
  const endMs = Math.max(
    ...split.holdout.map((coin) => coin.bars[coin.bars.length - 1].t),
  )
  const passed =
    metrics.returnPct > 0 &&
    metrics.sharpe > 0.5 &&
    metrics.maxDrawdownPct <= 15 &&
    metrics.trades >= 20
  return {
    family: input.family,
    window: { startMs, endMs, cutoffMs: split.cutoffMs },
    metrics,
    passed,
  }
}

export class HoldoutError extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.name = "HoldoutError"
    this.status = status
  }
}

export const HOLDOUT_EVALUATION_LABEL = "holdout"

export interface HoldoutCheckResult extends HoldoutEvaluation {
  candidateId: string
  runId: string
}

async function resolveCandidateParams(
  candidateId: string,
): Promise<{ family: StrategyFamily; params: StrategyParams }> {
  const { prisma } = await import("@/lib/prisma")
  const seat = await prisma.strategyCompetitionSeat.findFirst({
    where: { candidate_id: candidateId },
    orderBy: { created_at: "desc" },
    select: { family: true, params: true },
  })
  if (seat?.params && typeof seat.params === "object" && !Array.isArray(seat.params)) {
    return { family: seat.family as StrategyFamily, params: seat.params as unknown as StrategyParams }
  }
  const evaluation = await prisma.strategyEvaluation.findFirst({
    where: { candidate_id: candidateId, window_label: "full", passed: true },
    orderBy: { score: "desc" },
    select: { family: true, params: true },
  })
  if (evaluation?.params && typeof evaluation.params === "object" && !Array.isArray(evaluation.params)) {
    return {
      family: evaluation.family as StrategyFamily,
      params: evaluation.params as unknown as StrategyParams,
    }
  }
  throw new HoldoutError("No strategy parameters found for this candidate", 404)
}

/**
 * One-shot holdout confirmation with an audit trail. The first call records a
 * `strategy_evaluations` row (`window_label = "holdout"`), merges the result
 * into `candidate.validation_summary.holdout`, and any later call for the same
 * candidate is refused with 409 — the holdout cannot be re-rolled until it
 * passes.
 */
export async function runLockedHoldoutCheck(input: {
  candidateId: string
  family?: StrategyFamily
  params?: StrategyParams
  market?: MarketSeries[]
  holdoutDays?: number
}): Promise<HoldoutCheckResult> {
  const { prisma } = await import("@/lib/prisma")
  const candidate = await prisma.strategyCandidate.findUnique({
    where: { id: input.candidateId },
    select: { id: true, validation_summary: true },
  })
  if (!candidate) throw new HoldoutError("Strategy candidate not found", 404)

  const prior = await prisma.strategyEvaluation.count({
    where: { candidate_id: input.candidateId, window_label: HOLDOUT_EVALUATION_LABEL },
  })
  if (prior > 0) {
    throw new HoldoutError("Holdout already evaluated for this candidate (one-shot)", 409)
  }

  const resolved =
    input.family && input.params
      ? { family: input.family, params: input.params }
      : await resolveCandidateParams(input.candidateId)

  const market = input.market ?? (await loadGateValidationMarket(730))
  const evaluation = evaluateHoldout({
    family: resolved.family,
    params: resolved.params,
    market,
    holdoutDays: input.holdoutDays,
  })
  if (!evaluation) {
    throw new HoldoutError("Market data cannot be split into research and holdout", 503)
  }

  const runId = randomUUID()
  const previous =
    candidate.validation_summary &&
    typeof candidate.validation_summary === "object" &&
    !Array.isArray(candidate.validation_summary)
      ? (candidate.validation_summary as Record<string, unknown>)
      : {}
  const holdoutSummary = {
    protocol: HOLDOUT_PROTOCOL,
    runId,
    holdoutDays: input.holdoutDays ?? HOLDOUT_DAYS,
    windowStart: new Date(evaluation.window.startMs).toISOString(),
    windowEnd: new Date(evaluation.window.endMs).toISOString(),
    cutoff: new Date(evaluation.window.cutoffMs).toISOString(),
    oosReturnPct: evaluation.metrics.returnPct,
    oosSharpe: evaluation.metrics.sharpe,
    oosMaxDrawdownPct: evaluation.metrics.maxDrawdownPct,
    trades: evaluation.metrics.trades,
    passed: evaluation.passed,
  }

  await prisma.strategyEvaluation.create({
    data: {
      candidate_id: input.candidateId,
      run_id: runId,
      family: resolved.family,
      params: { ...resolved.params, protocol: HOLDOUT_PROTOCOL } as Prisma.InputJsonValue,
      window_label: HOLDOUT_EVALUATION_LABEL,
      window_start: new Date(evaluation.window.startMs),
      window_end: new Date(evaluation.window.endMs),
      metrics: {
        ...evaluation.metrics,
        holdoutDays: input.holdoutDays ?? HOLDOUT_DAYS,
        cutoff: new Date(evaluation.window.cutoffMs).toISOString(),
      } as unknown as Prisma.InputJsonValue,
      score: evaluation.metrics.sharpe,
      passed: evaluation.passed,
    },
  })
  await prisma.strategyCandidate.update({
    where: { id: input.candidateId },
    data: {
      validation_summary: { ...previous, holdout: holdoutSummary } as unknown as Prisma.InputJsonValue,
      last_evaluated_at: new Date(),
    },
  })

  return {
    ...evaluation,
    candidateId: input.candidateId,
    runId,
  }
}
