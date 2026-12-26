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
  type StrategyParams,
  type StrategyVariant,
} from "./backtest"
import { ensureCuratedCandidates } from "./curated"
import { loadGateValidationMarket, type MarketSeries } from "./market-data"
import {
  aggregateRegimes,
  classifyWindow,
  classifyWindowLagged,
  loadRegimeConfig,
  type FoldRegime,
  type RegimeMatrix,
} from "./regimes"
import { profileTrader } from "./trader-watch"
import {
  bonferroniP,
  deflatedSharpeRatio,
  excessKurtosis,
  mean as sampleMean,
  probabilityOfBacktestOverfitting,
  skewness,
  stdDev,
} from "./stats"
import {
  countRegisteredTrials,
  effectiveTrialCount,
  registerTrials,
  type StrategyTrialInput,
} from "./trials"
import { HOLDOUT_DAYS } from "./holdout"

const PROTOCOL = "v2-walkforward-gate-2h"
const VALIDATION_DAYS = 730
const TRAIN_DAYS = 90
const TEST_DAYS = 30
const STEP_DAYS = 30
const WARMUP_DAYS = 180
const BOOTSTRAP_TRIALS = 2000
const TRAINER_PROTOCOL = "trader-hypothesis-gate-2h"
const RESEARCH_DAYS = VALIDATION_DAYS - HOLDOUT_DAYS
const DATASET = "gate.io:BTC/ETH/SOL:2h:730d"
const ADJUSTED_P_GATE = 0.1
const DSR_GATE = 0.9
const PBO_GATE = 0.5

const DAY_MS = 86_400_000

export interface FoldRecord {
  fold: number
  trainStart: string
  testStart: string
  testEnd: string
  selectedLabel: string
  selectedParams: Record<string, unknown>
  test: AggregateMetrics
  regime?: FoldRegime
  regimeLagged?: FoldRegime | null
}

export interface FamilyValidation {
  family: StrategyFamily
  candidateId: string
  candidateName: string
  variantCount: number
  folds: FoldRecord[]
  selectedCounts: Record<string, number>
  oosReturnPct: number
  oosMaxDrawdownPct: number
  oosSharpe: number
  positiveFolds: number
  totalFolds: number
  trades: number
  nominalP: number
  adjustedP: number
  trialFactor: number
  deflatedSharpe: number
  pbo: number | null
  passed: boolean
  validationStatus: "validated" | "provisional" | "failed"
  regimes: RegimeMatrix
  regimesLagged: RegimeMatrix
}

export interface ValidationV2Summary {
  protocol: "v2-walkforward-gate-2h"
  resolution: "2h"
  source: "gate.io USDT perpetual"
  proxy: true
  runId: string
  generatedAt: string
  days: number
  researchDays: number
  holdoutDays: number
  trainDays: number
  testDays: number
  families: FamilyValidation[]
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

/** Deterministic bootstrap p-value for "mean fold return > 0". */
export function bootstrapPValue(returns: number[], trials = BOOTSTRAP_TRIALS): number {
  if (returns.length === 0) return 1
  let state = 2166136261
  const rand = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }

  let nonPositive = 0
  for (let trial = 0; trial < trials; trial += 1) {
    let sum = 0
    for (let index = 0; index < returns.length; index += 1) {
      sum += returns[Math.floor(rand() * returns.length)]
    }
    if (sum / returns.length <= 0) nonPositive += 1
  }

  // Add-one smoothing avoids claiming p=0 from a finite sample.
  return (nonPositive + 1) / (trials + 1)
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
    sharpe: std > 0 ? round((mean / std) * Math.sqrt(12), 3) : 0,
  }
}

async function validateFamily(
  family: StrategyFamily,
  variants: StrategyVariant[],
  market: MarketSeries[],
  candidate: { id: string; name: string },
  interval: "1h" | "2h",
  runId: string,
): Promise<FamilyValidation> {
  const regimeConfig = await loadRegimeConfig()
  const end = market[0].bars[market[0].bars.length - 1].t
  const start = market[0].bars[0].t
  // Gate's 10,000-point history limit gives 833 days at 2h but only 416 days
  // at 1h. This is a 2h proxy with lookbacks scaled ÷2 to preserve the time
  // horizon; it is not an exact 1h validation.
  const adaptedVariants: StrategyVariant[] = variants.map((variant) => ({
    ...variant,
    params: {
      ...variant.params,
      lookback: Math.max(3, Math.round(variant.params.lookback / 2)),
      ...(variant.params.rebalanceBars
        ? { rebalanceBars: Math.max(1, Math.round(variant.params.rebalanceBars / 2)) }
        : {}),
    },
    label: `${variant.label} · 2h`,
  }))

  const isCrossSectional = family.startsWith("cross_sectional")
  const folds: FoldRecord[] = []
  const selectedCounts: Record<string, number> = {}
  const variantTestReturns: number[][] = adaptedVariants.map(() => [])
  let foldIndex = 0

  for (
    let offset = WARMUP_DAYS * DAY_MS;
    offset + (TRAIN_DAYS + TEST_DAYS) * DAY_MS <= RESEARCH_DAYS * DAY_MS;
    offset += STEP_DAYS * DAY_MS
  ) {
    const trainStart = start + offset
    const trainEnd = trainStart + TRAIN_DAYS * DAY_MS
    const testEnd = Math.min(trainEnd + TEST_DAYS * DAY_MS, end)
    if (testEnd <= trainEnd) break

    const trainMarket = sliceBars(market, trainStart, trainEnd)
    const testMarket = sliceBars(market, trainEnd, testEnd)
    if (trainMarket.some((coin) => coin.bars.length < 500)) continue
    if (testMarket.some((coin) => coin.bars.length < 150)) continue

    let best: { variant: StrategyVariant; score: number; train: AggregateMetrics } | null = null
    for (const variant of adaptedVariants) {
      const train = isCrossSectional
        ? backtestCrossSectional(trainMarket, variant.params)
        : aggregateResults(
            trainMarket.map((coin) => backtestBars(coin.bars, family, variant.params)),
          )
      const score = trainScore(train)
      if (!best || score > best.score) best = { variant, score, train }
    }
    if (!best) continue
    const selected = best

    const test = isCrossSectional
      ? backtestCrossSectional(testMarket, selected.variant.params)
      : aggregateResults(
          testMarket.map((coin) => backtestBars(coin.bars, family, selected.variant.params)),
        )
    // PBO needs every variant's out-of-sample return on each test window.
    adaptedVariants.forEach((variant, variantIndex) => {
      if (variant === selected.variant) {
        variantTestReturns[variantIndex].push(test.returnPct)
        return
      }
      const variantTest = isCrossSectional
        ? backtestCrossSectional(testMarket, variant.params)
        : aggregateResults(testMarket.map((coin) => backtestBars(coin.bars, family, variant.params)))
      variantTestReturns[variantIndex].push(variantTest.returnPct)
    })
    selectedCounts[selected.variant.label] =
      (selectedCounts[selected.variant.label] ?? 0) + 1
    folds.push({
      fold: foldIndex + 1,
      trainStart: new Date(trainStart).toISOString(),
      testStart: new Date(trainEnd).toISOString(),
      testEnd: new Date(testEnd).toISOString(),
      selectedLabel: selected.variant.label,
      selectedParams: { ...selected.variant.params, label: selected.variant.label },
      test,
      regime: classifyWindow(market, trainEnd, testEnd, regimeConfig, interval),
      regimeLagged: classifyWindowLagged(market, trainEnd, testEnd, regimeConfig, interval),
    })
    foldIndex += 1
  }

  if (folds.length === 0) {
    throw new Error(`${family}: no walk-forward folds produced`)
  }

  const returns = folds.map((fold) => fold.test.returnPct)
  const aggregate = foldAggregate(returns)
  const positiveFolds = returns.filter((value) => value > 0).length
  const trades = folds.reduce((sum, fold) => sum + fold.test.trades, 0)
  const nominalP = bootstrapPValue(returns)

  await registerTrials(
    adaptedVariants.map(
      (variant): StrategyTrialInput => ({
        protocol: PROTOCOL,
        family,
        variantLabel: variant.label,
        params: { ...variant.params },
        dataset: DATASET,
        windowStart: new Date(start).toISOString(),
        windowEnd: new Date(start + RESEARCH_DAYS * DAY_MS).toISOString(),
        source: "validation",
        runId,
      }),
    ),
  )
  const registered = await countRegisteredTrials(PROTOCOL, family)
  const trialFactor = effectiveTrialCount(adaptedVariants.length, registered)
  const adjustedP = bonferroniP(nominalP, trialFactor)

  const foldFractions = returns.map((value) => value / 100)
  const foldStd = stdDev(foldFractions)
  const deflatedSharpe = round(
    deflatedSharpeRatio({
      sharpe: foldStd > 0 ? sampleMean(foldFractions) / foldStd : 0,
      observations: foldFractions.length,
      skewness: skewness(foldFractions),
      excessKurtosis: excessKurtosis(foldFractions),
      trials: trialFactor,
    }).dsr,
    4,
  )
  const positiveRate = positiveFolds / folds.length
  const pbo = probabilityOfBacktestOverfitting(
    variantTestReturns.map((series) => series.map((value) => value / 100)),
    { slices: 8 },
  )
  const pboValue = pbo === null ? null : round(pbo, 4)

  const passed =
    aggregate.totalReturnPct > 0 &&
    aggregate.sharpe > 0.5 &&
    aggregate.maxDrawdownPct <= 15 &&
    positiveRate >= 0.5 &&
    trades >= 20 &&
    adjustedP < ADJUSTED_P_GATE &&
    deflatedSharpe >= DSR_GATE &&
    pbo !== null &&
    pbo <= PBO_GATE

  // 2h bars on Gate's USDT perps, not Hyperliquid 1h execution. Keep it
  // provisional; live still needs the same-venue paper forward gate.
  const validationStatus: FamilyValidation["validationStatus"] = passed
    ? "provisional"
    : "failed"
  const regimes = aggregateRegimes(
    folds
      .filter((fold): fold is typeof fold & { regime: FoldRegime } => Boolean(fold.regime))
      .map((fold) => ({ regime: fold.regime, returnPct: fold.test.returnPct })),
  )
  const regimesLagged = aggregateRegimes(
    folds
      .filter((fold): fold is typeof fold & { regimeLagged: FoldRegime } =>
        Boolean(fold.regimeLagged),
      )
      .map((fold) => ({ regime: fold.regimeLagged as FoldRegime, returnPct: fold.test.returnPct })),
  )

  return {
    family,
    candidateId: candidate.id,
    candidateName: candidate.name,
    variantCount: adaptedVariants.length,
    folds,
    selectedCounts,
    oosReturnPct: aggregate.totalReturnPct,
    oosMaxDrawdownPct: aggregate.maxDrawdownPct,
    oosSharpe: aggregate.sharpe,
    positiveFolds,
    totalFolds: folds.length,
    trades,
    nominalP: round(nominalP, 4),
    adjustedP: round(adjustedP, 4),
    trialFactor,
    deflatedSharpe,
    pbo: pboValue,
    passed,
    validationStatus,
    regimes,
    regimesLagged,
  }
}

export async function runValidationV2(): Promise<ValidationV2Summary> {
  const market = await loadGateValidationMarket(VALIDATION_DAYS)
  const curated = await ensureCuratedCandidates()
  const allVariants = buildStrategyVariants()
  const runId = randomUUID()
  const families: StrategyFamily[] = [
    "momentum",
    "mean_reversion",
    "trend",
    "breakout",
    "cross_sectional_momentum",
    "cross_sectional_mean_reversion",
  ]
  const results: FamilyValidation[] = []

  for (const family of families) {
    const candidate = curated.get(family)
    if (!candidate) continue
    const variants = allVariants.filter((variant) => variant.family === family)
    const result = await validateFamily(family, variants, market, candidate, "2h", runId)
    results.push(result)

    // Audit rows: one per fold plus a summary row.
    const rows = result.folds.map((fold) => ({
      candidate_id: candidate.id,
      run_id: runId,
      family,
      params: fold.selectedParams as Prisma.InputJsonValue,
      window_label: `wf_fold_${fold.fold}`,
      window_start: new Date(fold.testStart),
      window_end: new Date(fold.testEnd),
      metrics: {
        ...fold.test,
        regime: fold.regime ?? null,
        regimeLagged: fold.regimeLagged ?? null,
      } as unknown as Prisma.InputJsonValue,
      score: fold.test.returnPct,
      passed: fold.test.returnPct > 0,
    }))
    await prisma.strategyEvaluation.createMany({
      data: [
        ...rows,
        {
          candidate_id: candidate.id,
          run_id: runId,
          family,
          params: {
            protocol: "v2-walkforward-gate-2h",
            resolution: "2h",
            source: "gate.io USDT perpetual",
          } as Prisma.InputJsonValue,
          window_label: "wf_summary",
          window_start: new Date(result.folds[0].testStart),
          window_end: new Date(result.folds[result.folds.length - 1].testEnd),
          metrics: {
            oosReturnPct: result.oosReturnPct,
            oosMaxDrawdownPct: result.oosMaxDrawdownPct,
            oosSharpe: result.oosSharpe,
            positiveFolds: result.positiveFolds,
            totalFolds: result.totalFolds,
            trades: result.trades,
            nominalP: result.nominalP,
            adjustedP: result.adjustedP,
            trialFactor: result.trialFactor,
            deflatedSharpe: result.deflatedSharpe,
            pbo: result.pbo,
            selectedCounts: result.selectedCounts,
            regimes: result.regimes,
            regimesLagged: result.regimesLagged,
          } as unknown as Prisma.InputJsonValue,
          score: result.oosSharpe,
          passed: result.passed,
        },
      ],
    })

    await prisma.strategyCandidate.update({
      where: { id: candidate.id },
      data: {
        status: result.validationStatus === "failed" ? "discovered" : "screened",
        validation_status: result.validationStatus,
        validation_summary: {
          protocol: "v2-walkforward-gate-2h",
          resolution: "2h",
          source: "gate.io USDT perpetual",
          proxy: true,
          runId,
          oosReturnPct: result.oosReturnPct,
          oosMaxDrawdownPct: result.oosMaxDrawdownPct,
          oosSharpe: result.oosSharpe,
          positiveFolds: result.positiveFolds,
          totalFolds: result.totalFolds,
          trades: result.trades,
          nominalP: result.nominalP,
          adjustedP: result.adjustedP,
          trialFactor: result.trialFactor,
          deflatedSharpe: result.deflatedSharpe,
          pbo: result.pbo,
          holdoutDays: HOLDOUT_DAYS,
          regimes: result.regimes,
          regimesLagged: result.regimesLagged,
        } as unknown as Prisma.InputJsonValue,
        last_evaluated_at: new Date(),
      },
    })
  }

  return {
    protocol: PROTOCOL,
    resolution: "2h",
    source: "gate.io USDT perpetual",
    proxy: true,
    runId,
    generatedAt: new Date().toISOString(),
    days: VALIDATION_DAYS,
    researchDays: RESEARCH_DAYS,
    holdoutDays: HOLDOUT_DAYS,
    trainDays: TRAIN_DAYS,
    testDays: TEST_DAYS,
    families: results,
  }
}

export interface TraderHypothesisResult {
  address: string
  family: StrategyFamily
  lookback: number
  candidateId: string
  validationStatus: "provisional" | "failed"
  oosReturnPct: number
  oosMaxDrawdownPct: number
  oosSharpe: number
  positiveFolds: number
  totalFolds: number
  trades: number
  nominalP: number
  adjustedP: number
  trialFactor: number
  deflatedSharpe: number
  passed: boolean
  reason: string
}

export async function runTraderHypothesisValidation(
  address: string,
): Promise<TraderHypothesisResult> {
  const profile = await profileTrader(address)
  if (
    !profile.hypothesisSupported ||
    !profile.suggestedFamily ||
    !profile.hypothesisParams
  ) {
    throw new Error(profile.hypothesisReason)
  }

  const family = profile.suggestedFamily
  const originalParams = profile.hypothesisParams
  const lookback = originalParams.lookback
  const params: StrategyParams = {
    ...originalParams,
    lookback: Math.max(3, Math.round(originalParams.lookback / 2)),
    ...(originalParams.rebalanceBars
      ? { rebalanceBars: Math.max(1, Math.round(originalParams.rebalanceBars / 2)) }
      : {}),
  }
  const label = `Trader hint ${address.slice(0, 6)}…${address.slice(-4)} · ${family} ${lookback}h`

  const market = await loadGateValidationMarket(VALIDATION_DAYS)
  const start = market[0].bars[0].t
  const end = market[0].bars[market[0].bars.length - 1].t
  const folds: FoldRecord[] = []

  for (
    let offset = WARMUP_DAYS * DAY_MS;
    offset + (TRAIN_DAYS + TEST_DAYS) * DAY_MS <= RESEARCH_DAYS * DAY_MS;
    offset += STEP_DAYS * DAY_MS
  ) {
    const testStart = start + offset + TRAIN_DAYS * DAY_MS
    const testEnd = Math.min(testStart + TEST_DAYS * DAY_MS, end)
    if (testEnd <= testStart) break
    const testMarket = sliceBars(market, testStart, testEnd)
    if (testMarket.some((coin) => coin.bars.length < 150)) continue
    const test =
      family.startsWith("cross_sectional")
        ? backtestCrossSectional(testMarket, params)
        : aggregateResults(
            testMarket.map((coin) => backtestBars(coin.bars, family, params)),
          )
    folds.push({
      fold: folds.length + 1,
      trainStart: new Date(testStart - TRAIN_DAYS * DAY_MS).toISOString(),
      testStart: new Date(testStart).toISOString(),
      testEnd: new Date(testEnd).toISOString(),
      selectedLabel: label,
      selectedParams: { ...params, label },
      test,
    })
  }

  if (folds.length === 0) throw new Error("No walk-forward folds produced")

  const returns = folds.map((fold) => fold.test.returnPct)
  const aggregate = foldAggregate(returns)
  const positiveFolds = returns.filter((value) => value > 0).length
  const trades = folds.reduce((sum, fold) => sum + fold.test.trades, 0)
  const nominalP = bootstrapPValue(returns)

  const runId = randomUUID()
  await registerTrials([
    {
      protocol: TRAINER_PROTOCOL,
      family,
      variantLabel: label,
      params: { ...params },
      dataset: DATASET,
      windowStart: new Date(start).toISOString(),
      windowEnd: new Date(start + RESEARCH_DAYS * DAY_MS).toISOString(),
      source: "trader-watch",
      runId,
    },
  ])
  const registered = await countRegisteredTrials(TRAINER_PROTOCOL, family)
  // Four broad families were used to choose this mapping; the registry adds
  // every hypothesis ever tried for this family.
  const trialFactor = effectiveTrialCount(4, registered)
  const adjustedP = bonferroniP(nominalP, trialFactor)
  const foldFractions = returns.map((value) => value / 100)
  const foldStd = stdDev(foldFractions)
  const deflatedSharpe = round(
    deflatedSharpeRatio({
      sharpe: foldStd > 0 ? sampleMean(foldFractions) / foldStd : 0,
      observations: foldFractions.length,
      skewness: skewness(foldFractions),
      excessKurtosis: excessKurtosis(foldFractions),
      trials: trialFactor,
    }).dsr,
    4,
  )
  const passed =
    aggregate.totalReturnPct > 0 &&
    aggregate.sharpe > 0.5 &&
    aggregate.maxDrawdownPct <= 15 &&
    positiveFolds / folds.length >= 0.5 &&
    trades >= 20 &&
    adjustedP < ADJUSTED_P_GATE &&
    deflatedSharpe >= DSR_GATE
  const validationStatus = passed ? "provisional" : "failed"
  const sourceKey = `trader:${address.toLowerCase()}:${family}:${lookback}`
  const candidate = await prisma.strategyCandidate.upsert({
    where: { source_key: sourceKey },
    create: {
      source_key: sourceKey,
      source_type: "trader",
      source_url: `https://app.hyperliquid.xyz/explorer/address/${address}`,
      name: label,
      summary: profile.hypothesisReason,
      license: "PUBLIC-DATA",
      strategy_type: "logic",
      runtime_supported: true,
      status: passed ? "screened" : "discovered",
      validation_status: validationStatus,
      validation_summary: {
        protocol: "trader-hypothesis-gate-2h",
        proxy: true,
        runId,
        oosReturnPct: aggregate.totalReturnPct,
        oosSharpe: aggregate.sharpe,
        oosMaxDrawdownPct: aggregate.maxDrawdownPct,
        positiveFolds,
        totalFolds: folds.length,
        trades,
        nominalP: round(nominalP, 4),
        adjustedP: round(adjustedP, 4),
        trialFactor,
        deflatedSharpe,
      } as Prisma.InputJsonValue,
      tags: ["trader-watch", family],
      metadata: {
        traderAddress: address.toLowerCase(),
        family,
        lookback,
        resolution: "2h",
        source: "gate.io USDT perpetual",
        runtime: "supported",
      } as Prisma.InputJsonValue,
      last_evaluated_at: new Date(),
    },
    update: {
      name: label,
      summary: profile.hypothesisReason,
      runtime_supported: true,
      status: passed ? "screened" : "discovered",
      validation_status: validationStatus,
      validation_summary: {
        protocol: "trader-hypothesis-gate-2h",
        proxy: true,
        runId,
        oosReturnPct: aggregate.totalReturnPct,
        oosSharpe: aggregate.sharpe,
        oosMaxDrawdownPct: aggregate.maxDrawdownPct,
        positiveFolds,
        totalFolds: folds.length,
        trades,
        nominalP: round(nominalP, 4),
        adjustedP: round(adjustedP, 4),
        trialFactor,
        deflatedSharpe,
      } as Prisma.InputJsonValue,
      last_evaluated_at: new Date(),
    },
  })

  await prisma.strategyEvaluation.createMany({
    data: [
      ...folds.map((fold) => ({
        candidate_id: candidate.id,
        run_id: runId,
        family,
        params: {
          ...fold.selectedParams,
          protocol: "trader-hypothesis-gate-2h",
          traderAddress: address.toLowerCase(),
        } as Prisma.InputJsonValue,
        window_label: `trader_wf_fold_${fold.fold}`,
        window_start: new Date(fold.testStart),
        window_end: new Date(fold.testEnd),
        metrics: fold.test as unknown as Prisma.InputJsonValue,
        score: fold.test.returnPct,
        passed: fold.test.returnPct > 0,
      })),
      {
        candidate_id: candidate.id,
        run_id: runId,
        family,
        params: { ...params, label } as Prisma.InputJsonValue,
        window_label: "trader_wf_summary",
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
          trialFactor,
          deflatedSharpe,
        } as unknown as Prisma.InputJsonValue,
        score: aggregate.sharpe,
        passed,
      },
    ],
  })

  return {
    address,
    family,
    lookback,
    candidateId: candidate.id,
    validationStatus,
    oosReturnPct: aggregate.totalReturnPct,
    oosMaxDrawdownPct: aggregate.maxDrawdownPct,
    oosSharpe: aggregate.sharpe,
    positiveFolds,
    totalFolds: folds.length,
    trades,
    nominalP: round(nominalP, 4),
    adjustedP: round(adjustedP, 4),
    trialFactor,
    deflatedSharpe,
    passed,
    reason: profile.hypothesisReason,
  }
}

export async function getValidationV2Summary(): Promise<{
  generatedAt: string | null
  families: Array<{
    candidateName: string
    family: string
    validationStatus: string
    summary: Record<string, unknown> | null
  }>
}> {
  const candidates = await prisma.strategyCandidate.findMany({
    where: {
      source_key: {
        in: [
          "curated:momentum-funding",
          "curated:mean-reversion",
          "curated:trend",
          "curated:breakout",
          "curated:cross-sectional",
        ],
      },
    },
    select: { name: true, validation_status: true, validation_summary: true, metadata: true },
  })
  return {
    generatedAt: null,
    families: candidates.map((candidate) => ({
      candidateName: candidate.name,
      family:
        candidate.metadata && typeof candidate.metadata === "object"
          ? String((candidate.metadata as Record<string, unknown>).family ?? "")
          : "",
      validationStatus: candidate.validation_status,
      summary:
        candidate.validation_summary && typeof candidate.validation_summary === "object"
          ? (candidate.validation_summary as Record<string, unknown>)
          : null,
    })),
  }
}
