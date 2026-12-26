import { randomUUID } from "node:crypto"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import {
  aggregateResults,
  backtestBars,
  buildStrategyVariants,
  scoreAggregate,
  type BacktestResult,
  type StrategyFamily,
} from "./backtest"
import { ensureCuratedCandidates } from "./curated"
import { loadTournamentMarket, type MarketBar } from "./market-data"
import { registerTrials } from "./trials"
import type { TournamentLeaderboard } from "./types"

function splitWindows(bars: MarketBar[]): MarketBar[][] {
  const third = Math.floor(bars.length / 3)
  return [bars.slice(0, third), bars.slice(third, third * 2), bars.slice(third * 2)]
}

function withoutEquity(result: BacktestResult): Omit<BacktestResult, "equity"> {
  return {
    returnPct: result.returnPct,
    buyHoldPct: result.buyHoldPct,
    maxDrawdownPct: result.maxDrawdownPct,
    sharpe: result.sharpe,
    trades: result.trades,
    winRate: result.winRate,
    feesUsd: result.feesUsd,
    fundingUsd: result.fundingUsd,
  }
}

export interface TournamentRunResult {
  runId: string
  days: number
  variants: number
  evaluations: number
  passed: number
}

export async function runStrategyTournament(days = 90): Promise<TournamentRunResult> {
  const market = await loadTournamentMarket(days)
  if (market.length === 0) throw new Error("No market data")
  const curated = await ensureCuratedCandidates()
  const variants = buildStrategyVariants()
  const runId = randomUUID()
  const primaryBars = market[0].bars
  const primaryWindows = splitWindows(primaryBars)

  const rows: Array<{
    candidate_id: string
    run_id: string
    family: string
    params: Prisma.InputJsonValue
    window_label: string
    window_start: Date
    window_end: Date
    metrics: Prisma.InputJsonValue
    score: number
    passed: boolean
  }> = []

  for (const variant of variants) {
    const candidate = curated.get(variant.family)
    if (!candidate) continue

    const fullByCoin = market.map((series) =>
      backtestBars(series.bars, variant.family, variant.params),
    )
    const full = aggregateResults(fullByCoin)

    const windows = [0, 1, 2].map((index) =>
      aggregateResults(
        market.map((series) =>
          backtestBars(splitWindows(series.bars)[index], variant.family, variant.params),
        ),
      ),
    )

    const scored = scoreAggregate(full, windows)
    const windowMetrics = windows.map((metrics, index) => ({
      label: `window_${index + 1}`,
      ...metrics,
    }))

    const baseMetrics = {
      ...full,
      positiveWindows: scored.positiveWindows,
      windows: windowMetrics,
      perCoin: fullByCoin.map((result, index) => ({
        coin: market[index].coin,
        ...withoutEquity(result),
      })),
    }

    rows.push({
      candidate_id: candidate.id,
      run_id: runId,
      family: variant.family,
      params: { ...variant.params, label: variant.label } as Prisma.InputJsonValue,
      window_label: "full",
      window_start: new Date(primaryBars[0].t),
      window_end: new Date(primaryBars[primaryBars.length - 1].t),
      metrics: baseMetrics as unknown as Prisma.InputJsonValue,
      score: scored.score,
      passed: scored.passed,
    })

    windows.forEach((metrics, index) => {
      const windowBars = primaryWindows[index]
      rows.push({
        candidate_id: candidate.id,
        run_id: runId,
        family: variant.family,
        params: { ...variant.params, label: variant.label } as Prisma.InputJsonValue,
        window_label: `window_${index + 1}`,
        window_start: new Date(windowBars[0].t),
        window_end: new Date(windowBars[windowBars.length - 1].t),
        metrics: {
          ...metrics,
          label: `window_${index + 1}`,
        } as Prisma.InputJsonValue,
        score: metrics.returnPct,
        passed: metrics.returnPct > 0,
      })
    })
  }

  await prisma.strategyEvaluation.createMany({ data: rows })

  await registerTrials(
    variants.map((variant) => ({
      protocol: "tournament-90d",
      family: variant.family,
      variantLabel: variant.label,
      params: { ...variant.params },
      dataset: `hyperliquid:BTC/ETH/SOL:1h:${days}d`,
      windowStart: new Date(primaryBars[0].t).toISOString(),
      windowEnd: new Date(primaryBars[primaryBars.length - 1].t).toISOString(),
      source: "tournament",
      runId,
    })),
  )

  for (const family of ["momentum", "mean_reversion", "funding_carry"] as StrategyFamily[]) {
    const candidate = curated.get(family)
    if (!candidate) continue
    const best = rows
      .filter((row) => row.family === family && row.window_label === "full")
      .sort((a, b) => b.score - a.score)[0]
    if (!best) continue
    const current = await prisma.strategyCandidate.findUnique({
      where: { id: candidate.id },
      select: { validation_status: true },
    })
    // A new 90-day screen must never resurrect a candidate that already failed
    // the 2-year walk-forward. The daily 04:15 tournament runs before the
    // 04:45 validation; without this guard it would flip failed → screened
    // for half an hour.
    const canPromote = best.passed && current?.validation_status !== "failed"

    await prisma.strategyCandidate.update({
      where: { id: candidate.id },
      data: {
        best_score: best.score,
        last_evaluated_at: new Date(),
        ...(canPromote ? { status: "screened" } : {}),
      },
    })
  }

  return {
    runId,
    days,
    variants: variants.length,
    evaluations: rows.length,
    passed: rows.filter((row) => row.window_label === "full" && row.passed).length,
  }
}

function metricNumber(metrics: Record<string, unknown>, key: string): number {
  const value = metrics[key]
  return typeof value === "number" ? value : Number(value ?? 0)
}

export async function getTournamentLeaderboard(): Promise<TournamentLeaderboard> {
  const latest = await prisma.strategyEvaluation.findFirst({
    orderBy: { created_at: "desc" },
    select: { run_id: true, created_at: true },
  })
  if (!latest) return { runId: null, generatedAt: null, rows: [] }

  const evaluations = await prisma.strategyEvaluation.findMany({
    where: { run_id: latest.run_id, window_label: "full" },
    orderBy: [{ passed: "desc" }, { score: "desc" }],
    take: 25,
    select: {
      id: true,
      family: true,
      params: true,
      metrics: true,
      score: true,
      passed: true,
      candidate: { select: { name: true } },
    },
  })

  return {
    runId: latest.run_id,
    generatedAt: latest.created_at.toISOString(),
    rows: evaluations.map((row) => {
      const metrics = (row.metrics ?? {}) as Record<string, unknown>
      const params = (row.params ?? {}) as Record<string, unknown>
      const windows = Array.isArray(metrics.windows)
        ? (metrics.windows as Array<Record<string, unknown>>)
        : []
      return {
        id: row.id,
        candidateName: row.candidate.name,
        family: row.family,
        paramsLabel: typeof params.label === "string" ? params.label : row.family,
        returnPct: metricNumber(metrics, "returnPct"),
        buyHoldPct: metricNumber(metrics, "buyHoldPct"),
        maxDrawdownPct: metricNumber(metrics, "maxDrawdownPct"),
        sharpe: metricNumber(metrics, "sharpe"),
        trades: metricNumber(metrics, "trades"),
        winRate: metricNumber(metrics, "winRate"),
        positiveWindows: metricNumber(metrics, "positiveWindows"),
        windowReturns: windows.map((window) => metricNumber(window, "returnPct")),
        passed: row.passed,
        score: row.score,
      }
    }),
  }
}
