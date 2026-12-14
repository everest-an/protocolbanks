import { randomUUID } from "node:crypto"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import {
  aggregateResults,
  backtestBars,
  backtestCrossSectional,
  buildStrategyVariants,
  type AggregateMetrics,
  type StrategyFamily,
} from "./backtest"
import { ensureCuratedCandidates } from "./curated"
import { loadGateValidationMarket, type MarketSeries } from "./market-data"
import {
  aggregateRegimes,
  classifyWindow,
  loadRegimeConfig,
  type FoldRegime,
  type RegimeMatrix,
} from "./regimes"
import { bootstrapPValue } from "./validation-v2"

/**
 * Exact 1h validation on Gate's recent 10,000 points (~416 days). This is the
 * closest free approximation to the deployed 1h runtime; it is cross-venue and
 * only 400 days, so it can only confirm or reject the 2h result — it cannot
 * upgrade a candidate to "validated".
 */

const DAY_MS = 86_400_000
const DAYS = 400
const WARMUP_DAYS = 60
const TRAIN_DAYS = 60
const TEST_DAYS = 30
const STEP_DAYS = 30

export interface FamilyExact1h {
  family: StrategyFamily
  candidateName: string
  oosReturnPct: number
  oosMaxDrawdownPct: number
  oosSharpe: number
  positiveFolds: number
  totalFolds: number
  trades: number
  nominalP: number
  adjustedP: number
  passed: boolean
  validationStatus: "provisional" | "failed"
  regimes: RegimeMatrix
}

export interface Exact1hSummary {
  protocol: "v2-exact-1h-gate"
  resolution: "1h"
  days: number
  families: FamilyExact1h[]
  runId: string
}

function round(value: number, digits = 2): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function sliceBars(series: MarketSeries[], start: number, end: number): MarketSeries[] {
  return series.map((coin) => ({
    coin: coin.coin,
    bars: coin.bars.filter((bar) => bar.t >= start && bar.t < end),
  }))
}

function trainScore(metrics: AggregateMetrics): number {
  return metrics.sharpe * 0.8 + metrics.returnPct / 10 - metrics.maxDrawdownPct / 20
}

function foldAggregate(returns: number[]): {
  totalReturnPct: number
  maxDrawdownPct: number
  sharpe: number
} {
  if (returns.length === 0) return { totalReturnPct: 0, maxDrawdownPct: 0, sharpe: 0 }
  let equity = 100
  let peak = 100
  let worst = 0
  for (const value of returns) {
    equity *= 1 + value / 100
    peak = Math.max(peak, equity)
    worst = Math.max(worst, ((peak - equity) / peak) * 100)
  }
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length
  const variance = returns.reduce((a, b) => a + (b - mean) ** 2, 0) / returns.length
  const std = Math.sqrt(variance)
  return {
    totalReturnPct: round(equity - 100),
    maxDrawdownPct: round(worst),
    // Folds are 30-day test windows, so annualize with 12 periods/year.
    sharpe: std > 0 ? round((mean / std) * Math.sqrt(12), 3) : 0,
  }
}

function variantTest(
  family: StrategyFamily,
  market: MarketSeries[],
  params: Parameters<typeof backtestBars>[2],
): AggregateMetrics {
  return family.startsWith("cross_sectional")
    ? backtestCrossSectional(market, params)
    : aggregateResults(market.map((coin) => backtestBars(coin.bars, family, params)))
}

export async function runExact1hValidation(): Promise<Exact1hSummary> {
  const market = await loadGateValidationMarket(DAYS, "1h")
  const curated = await ensureCuratedCandidates()
  const regimeConfig = await loadRegimeConfig()
  const variants = buildStrategyVariants()
  const runId = randomUUID()
  const families: StrategyFamily[] = [
    "momentum",
    "mean_reversion",
    "trend",
    "breakout",
    "cross_sectional_momentum",
    "cross_sectional_mean_reversion",
  ]
  const results: FamilyExact1h[] = []

  for (const family of families) {
    const candidate = curated.get(family)
    if (!candidate) continue
    const familyVariants = variants.filter((variant) => variant.family === family)
    const start = market[0].bars[0].t
    const end = market[0].bars[market[0].bars.length - 1].t
    const folds: Array<{
      fold: number
      testStart: number
      testEnd: number
      label: string
      params: typeof familyVariants[number]["params"]
      test: AggregateMetrics
      regime: FoldRegime
    }> = []

    for (
      let offset = WARMUP_DAYS * DAY_MS;
      offset + (TRAIN_DAYS + TEST_DAYS) * DAY_MS <= DAYS * DAY_MS;
      offset += STEP_DAYS * DAY_MS
    ) {
      const trainStart = start + offset
      const trainEnd = trainStart + TRAIN_DAYS * DAY_MS
      const testEnd = Math.min(trainEnd + TEST_DAYS * DAY_MS, end)
      if (testEnd <= trainEnd) break
      const trainMarket = sliceBars(market, trainStart, trainEnd)
      const testMarket = sliceBars(market, trainEnd, testEnd)
      if (trainMarket.some((coin) => coin.bars.length < 300)) continue
      if (testMarket.some((coin) => coin.bars.length < 150)) continue

      let best: { variant: (typeof familyVariants)[number]; score: number } | null = null
      for (const variant of familyVariants) {
        const score = trainScore(variantTest(family, trainMarket, variant.params))
        if (!best || score > best.score) best = { variant, score }
      }
      if (!best) continue
      const test = variantTest(family, testMarket, best.variant.params)
      folds.push({
        fold: folds.length + 1,
        testStart: trainEnd,
        testEnd,
        label: best.variant.label,
        params: best.variant.params,
        test,
        regime: classifyWindow(market, trainEnd, testEnd, regimeConfig, "1h"),
      })
    }

    if (folds.length === 0) continue
    const returns = folds.map((fold) => fold.test.returnPct)
    const aggregate = foldAggregate(returns)
    const positiveFolds = returns.filter((value) => value > 0).length
    const trades = folds.reduce((sum, fold) => sum + fold.test.trades, 0)
    const nominalP = bootstrapPValue(returns)
    const adjustedP = Math.min(1, nominalP * 45)
    const passed =
      aggregate.totalReturnPct > 0 &&
      aggregate.sharpe > 0.5 &&
      aggregate.maxDrawdownPct <= 15 &&
      positiveFolds / folds.length >= 0.5 &&
      trades >= 20 &&
      nominalP < 0.1
    const validationStatus = passed ? "provisional" : "failed"
    const regimes = aggregateRegimes(
      folds.map((fold) => ({ regime: fold.regime, returnPct: fold.test.returnPct })),
    )

    const current = await prisma.strategyCandidate.findUnique({
      where: { id: candidate.id },
      select: { validation_summary: true, validation_status: true },
    })
    const previous =
      current?.validation_summary && typeof current.validation_summary === "object"
        ? (current.validation_summary as Record<string, unknown>)
        : {}
    const existingFailed = current?.validation_status === "failed"
    const nextStatus = existingFailed ? "failed" : validationStatus
    const nextStage = nextStatus === "failed" ? "discovered" : "screened"

    await prisma.strategyCandidate.update({
      where: { id: candidate.id },
      data: {
        status: nextStage,
        validation_status: nextStatus,
        validation_summary: {
          ...previous,
          exact1h: {
            protocol: "v2-exact-1h-gate",
            resolution: "1h",
            days: DAYS,
            oosReturnPct: aggregate.totalReturnPct,
            oosSharpe: aggregate.sharpe,
            oosMaxDrawdownPct: aggregate.maxDrawdownPct,
            positiveFolds,
            totalFolds: folds.length,
            trades,
            nominalP: round(nominalP, 4),
            adjustedP: round(adjustedP, 4),
            validationStatus: nextStatus,
            regimes,
          },
        } as unknown as Prisma.InputJsonValue,
        last_evaluated_at: new Date(),
      },
    })

    await prisma.strategyEvaluation.createMany({
      data: [
        ...folds.map((fold) => ({
          candidate_id: candidate.id,
          run_id: runId,
          family,
          params: { ...fold.params, label: fold.label } as Prisma.InputJsonValue,
          window_label: `wf1h_fold_${fold.fold}`,
          window_start: new Date(fold.testStart),
          window_end: new Date(fold.testEnd),
          metrics: {
            ...fold.test,
            regime: fold.regime,
          } as unknown as Prisma.InputJsonValue,
          score: fold.test.returnPct,
          passed: fold.test.returnPct > 0,
        })),
        {
          candidate_id: candidate.id,
          run_id: runId,
          family,
          params: { protocol: "v2-exact-1h-gate" } as Prisma.InputJsonValue,
          window_label: "wf1h_summary",
          window_start: new Date(folds[0].testStart),
          window_end: new Date(folds[folds.length - 1].testEnd),
          metrics: {
            oosReturnPct: aggregate.totalReturnPct,
            oosSharpe: aggregate.sharpe,
            oosMaxDrawdownPct: aggregate.maxDrawdownPct,
            positiveFolds,
            totalFolds: folds.length,
            trades,
            nominalP: round(nominalP, 4),
            adjustedP: round(adjustedP, 4),
          } as unknown as Prisma.InputJsonValue,
          score: aggregate.sharpe,
          passed,
        },
      ],
    })

    results.push({
      family,
      candidateName: candidate.name,
      oosReturnPct: aggregate.totalReturnPct,
      oosMaxDrawdownPct: aggregate.maxDrawdownPct,
      oosSharpe: aggregate.sharpe,
      positiveFolds,
      totalFolds: folds.length,
      trades,
      nominalP: round(nominalP, 4),
      adjustedP: round(adjustedP, 4),
      passed,
      validationStatus: nextStatus === "failed" ? "failed" : "provisional",
      regimes,
    })
  }

  return {
    protocol: "v2-exact-1h-gate",
    resolution: "1h",
    days: DAYS,
    families: results,
    runId,
  }
}
