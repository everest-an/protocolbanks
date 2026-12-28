import { prisma } from "@/lib/prisma"
import {
  MIN_RANKED_TRADES,
  PERFORMANCE_METHODOLOGY,
  PERFORMANCE_WINDOWS,
  computePerformanceWindows,
  isPerformanceWindow,
  type EquityPointInput,
  type PerformanceMetrics,
  type PerformanceTrade,
  type PerformanceWindow,
} from "./performance"
import { BRAND_LOGO_URL, BRAND_WEBSITE } from "./report-brand"

export const LEADERBOARD_SORTS = [
  "score",
  "pnl",
  "roi",
  "drawdown",
  "sharpe",
  "winRate",
  "confidence",
] as const
export type LeaderboardSort = (typeof LEADERBOARD_SORTS)[number]

export const LEADERBOARD_DISCLAIMER =
  "All figures are server-computed from closed TradeRecord rows and the account equity curve. Paper and live results are labelled separately. Past performance is not a guarantee of future results; trading can lose the entire budget. No wallet addresses are published in this report."

export interface StrategyLeaderboardEntry {
  id: string
  rank: number | null
  ranked: boolean
  unrankedReason: string | null
  name: string
  definitionId: string | null
  definitionSlug: string | null
  profileUrl: string | null
  candidateId: string
  candidateName: string | null
  deploymentId: string
  provider: string
  model: string
  family: string
  stage: string
  mode: "paper" | "live"
  status: string
  promotionStatus: string
  proposalSource: string
  paramsLabel: string
  rationale: string | null
  hypothesis: string | null
  statedConfidence: number | null
  budgetUsd: number
  startedAt: string
  openTrades: number
  verifiable: boolean
  metrics: PerformanceMetrics
  windows: Record<PerformanceWindow, PerformanceMetrics>
}

export interface StrategyLeaderboard {
  generatedAt: string
  window: PerformanceWindow
  sort: LeaderboardSort
  methodology: string
  disclaimer: string
  entries: StrategyLeaderboardEntry[]
}

export interface LeaderboardQuery {
  window?: string | null
  sort?: string | null
  limit?: number | string | null
}

export function parseLeaderboardQuery(input: LeaderboardQuery = {}): {
  window: PerformanceWindow
  sort: LeaderboardSort
  limit: number
} {
  const window = isPerformanceWindow(input.window) ? input.window : "30d"
  const sort = (LEADERBOARD_SORTS as readonly string[]).includes(input.sort ?? "")
    ? (input.sort as LeaderboardSort)
    : "score"
  const rawLimit = Number(input.limit)
  const limit = Number.isFinite(rawLimit) ? Math.min(200, Math.max(1, Math.round(rawLimit))) : 50
  return { window, sort, limit }
}

function sortValue(entry: StrategyLeaderboardEntry, sort: LeaderboardSort): number | null {
  switch (sort) {
    case "score":
      return entry.metrics.riskAdjustedScore
    case "pnl":
      return entry.metrics.netPnl
    case "roi":
      return entry.metrics.roiPct
    case "drawdown":
      return entry.metrics.maxDrawdownPct
    case "sharpe":
      return entry.metrics.sharpe
    case "winRate":
      return entry.metrics.winRate
    case "confidence":
      return entry.metrics.confidence
  }
}

function compareEntries(a: StrategyLeaderboardEntry, b: StrategyLeaderboardEntry, sort: LeaderboardSort): number {
  const av = sortValue(a, sort)
  const bv = sortValue(b, sort)
  const missingA = av === null || !Number.isFinite(av)
  const missingB = bv === null || !Number.isFinite(bv)
  if (missingA !== missingB) return missingA ? 1 : -1
  if (!missingA && !missingB && av !== bv) {
    // Drawdown: lower is better. Every other sort: higher is better.
    return sort === "drawdown" ? av! - bv! : bv! - av!
  }
  return (
    (b.metrics.riskAdjustedScore ?? -Infinity) - (a.metrics.riskAdjustedScore ?? -Infinity) ||
    b.metrics.netPnl - a.metrics.netPnl ||
    a.name.localeCompare(b.name)
  )
}

/**
 * Rank eligible entries and put unranked entries after them. Eligibility uses
 * the existing competition rule: non-fallback and at least MIN_RANKED_TRADES
 * closed trades; a missing score also leaves the strategy unranked.
 */
export function rankLeaderboardEntries(
  entries: StrategyLeaderboardEntry[],
  sort: LeaderboardSort = "score",
): StrategyLeaderboardEntry[] {
  const evaluated = entries.map((entry) => {
    let unrankedReason: string | null = null
    if (entry.proposalSource === "fallback") unrankedReason = "fallback seat"
    else if (entry.metrics.trades < MIN_RANKED_TRADES) {
      unrankedReason = `fewer than ${MIN_RANKED_TRADES} closed trades in this window`
    } else if (entry.metrics.riskAdjustedScore === null) unrankedReason = "no equity curve to score"
    return { ...entry, unrankedReason, ranked: unrankedReason === null, rank: null as number | null }
  })

  const ranked = evaluated.filter((entry) => entry.ranked).sort((a, b) => compareEntries(a, b, sort))
  ranked.forEach((entry, index) => {
    entry.rank = index + 1
  })
  const unranked = evaluated.filter((entry) => !entry.ranked).sort((a, b) => compareEntries(a, b, sort))
  return [...ranked, ...unranked]
}

export function readEquity(stateJson: unknown): EquityPointInput[] {
  if (!stateJson || typeof stateJson !== "object" || Array.isArray(stateJson)) return []
  const raw = (stateJson as Record<string, unknown>).equity
  if (!Array.isArray(raw)) return []
  const points: EquityPointInput[] = []
  for (const point of raw) {
    if (!point || typeof point !== "object") continue
    const record = point as Record<string, unknown>
    const t = typeof record.t === "string" ? record.t : null
    const v = Number(record.v)
    if (t && Number.isFinite(v)) points.push({ t, v })
  }
  return points
}

export async function getStrategyLeaderboard(
  options: { window?: string | null; sort?: string | null; limit?: number | string | null; now?: Date } = {},
): Promise<StrategyLeaderboard> {
  const query = parseLeaderboardQuery(options)
  const now = options.now ?? new Date()
  const seats = await prisma.strategyCompetitionSeat.findMany({
    where: { owner_address: "platform", status: { in: ["active", "paused"] } },
    orderBy: { created_at: "asc" },
  })
  const deploymentIds = [...new Set(seats.map((seat) => seat.deployment_id))]
  if (!deploymentIds.length) {
    return {
      generatedAt: now.toISOString(),
      window: query.window,
      sort: query.sort,
      methodology: PERFORMANCE_METHODOLOGY,
      disclaimer: LEADERBOARD_DISCLAIMER,
      entries: [],
    }
  }

  const [deployments, accounts, trades, definitions] = await Promise.all([
    prisma.strategyDeployment.findMany({
      where: { id: { in: deploymentIds } },
      include: {
        candidate: { select: { id: true, name: true, validation_status: true, source_type: true } },
      },
    }),
    prisma.tradingAccount.findMany({
      where: { wallet_address: { in: [...new Set(seats.map((seat) => seat.wallet_address))] } },
      select: { wallet_address: true, state_json: true, budget_usd: true, public_track_record: true, status: true },
    }),
    prisma.tradeRecord.findMany({
      where: { strategy_deployment_id: { in: deploymentIds } },
      select: {
        id: true,
        strategy_deployment_id: true,
        mode: true,
        status: true,
        pnl: true,
        fees: true,
        opened_at: true,
        closed_at: true,
      },
    }),
    prisma.strategyDefinition.findMany({
      where: {
        competition_seat_id: { in: seats.map((seat) => seat.id) },
        visibility: { in: ["public", "unlisted"] },
        status: "active",
      },
      select: { id: true, slug: true, competition_seat_id: true },
    }),
  ])

  const deploymentMap = new Map(deployments.map((deployment) => [deployment.id, deployment]))
  const definitionBySeat = new Map(
    definitions
      .filter((definition) => definition.competition_seat_id)
      .map((definition) => [definition.competition_seat_id as string, definition]),
  )
  const accountMap = new Map(accounts.map((account) => [account.wallet_address, account]))
  const tradesByDeployment = new Map<string, typeof trades>()
  for (const trade of trades) {
    const key = trade.strategy_deployment_id
    if (!key) continue
    const list = tradesByDeployment.get(key) ?? []
    list.push(trade)
    tradesByDeployment.set(key, list)
  }

  const entries: StrategyLeaderboardEntry[] = seats.map((seat) => {
    const deployment = deploymentMap.get(seat.deployment_id)
    const account = accountMap.get(seat.wallet_address)
    const seatTrades = tradesByDeployment.get(seat.deployment_id) ?? []
    const closedTrades: PerformanceTrade[] = seatTrades
      .filter((trade) => trade.status === "closed")
      .map((trade) => ({
        id: trade.id,
        pnl: trade.pnl,
        fees: trade.fees,
        openedAt: trade.opened_at,
        closedAt: trade.closed_at ?? trade.opened_at,
      }))
    const budgetUsd =
      Number.isFinite(seat.budget_usd) && seat.budget_usd > 0
        ? seat.budget_usd
        : deployment?.budget_usd || account?.budget_usd || 500
    const params = (seat.params ?? {}) as Record<string, unknown>
    const windows = computePerformanceWindows({
      trades: closedTrades,
      equity: readEquity(account?.state_json),
      startingEquity: budgetUsd,
      now,
    })
    const stage = deployment?.stage ?? "paper"
    const metrics = windows[query.window]
    const definition = definitionBySeat.get(seat.id)
    return {
      id: seat.id,
      rank: null,
      ranked: false,
      unrankedReason: null,
      name: seat.name,
      definitionId: definition?.id ?? null,
      definitionSlug: definition?.slug ?? null,
      profileUrl: definition ? `${BRAND_WEBSITE}/strategy/${definition.slug}` : null,
      candidateId: seat.candidate_id,
      candidateName: deployment?.candidate?.name ?? null,
      deploymentId: seat.deployment_id,
      provider: seat.provider,
      model: seat.model,
      family: seat.family,
      stage,
      mode: stage === "live" ? "live" : "paper",
      status: seat.status,
      promotionStatus: seat.promotion_status,
      proposalSource: seat.proposal_source,
      paramsLabel: typeof params.label === "string" ? params.label : seat.family,
      rationale: seat.rationale,
      hypothesis: typeof params.hypothesis === "string" ? params.hypothesis : null,
      statedConfidence: typeof params.confidence === "number" ? params.confidence : null,
      budgetUsd,
      startedAt: seat.created_at.toISOString(),
      openTrades: seatTrades.filter((trade) => trade.status === "open").length,
      verifiable: stage === "live" && account?.public_track_record === true,
      metrics,
      windows,
    }
  })

  const ranked = rankLeaderboardEntries(entries, query.sort).slice(0, query.limit)
  return {
    generatedAt: now.toISOString(),
    window: query.window,
    sort: query.sort,
    methodology: PERFORMANCE_METHODOLOGY,
    disclaimer: LEADERBOARD_DISCLAIMER,
    entries: ranked,
  }
}

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value)
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function leaderboardToCsv(report: StrategyLeaderboard): string {
  const rows: unknown[][] = [
    ["ProtocolBANKS — Strategy Leaderboard Report"],
    ["Brand", "ProtocolBANKS"],
    ["Website", BRAND_WEBSITE],
    ["Logo", BRAND_LOGO_URL],
    ["Window", report.window],
    ["Sort", report.sort],
    ["Generated At", report.generatedAt],
    ["Export Filename", leaderboardFilename(report, "csv")],
    ["Methodology", report.methodology],
    ["Disclaimer", report.disclaimer],
    [],
    [
      "Rank",
      "Strategy",
      "Candidate",
      "Provider",
      "Model",
      "Family",
      "Stage",
      "Mode",
      "Window",
      "Net PnL (USD)",
      "Fees (USD)",
      "ROI %",
      "Max Drawdown %",
      "Sharpe",
      "Win Rate %",
      "Profit Factor",
      "Calmar",
      "Trades",
      "Open Trades",
      "Confidence",
      "Low Sample",
      "Risk-Adjusted Score",
      "Status",
      "Started At",
      "Window Start",
      "Window End",
      "Unranked Reason",
      "Profile URL",
    ],
  ]
  for (const entry of report.entries) {
    const m = entry.metrics
    rows.push([
      entry.rank ?? "",
      entry.name,
      entry.candidateName ?? "",
      entry.provider,
      entry.model,
      entry.family,
      entry.stage,
      entry.mode,
      report.window,
      m.netPnl,
      m.fees,
      m.roiPct ?? "",
      m.maxDrawdownPct,
      m.sharpe ?? "",
      m.winRate,
      m.profitFactor ?? "",
      m.calmar ?? "",
      m.trades,
      entry.openTrades,
      m.confidence,
      m.lowSample ? "yes" : "no",
      m.riskAdjustedScore ?? "",
      entry.status,
      entry.startedAt,
      m.windowStart ?? "",
      m.windowEnd,
      entry.unrankedReason ?? "",
      entry.profileUrl ?? "",
    ])
  }
  rows.push([])
  rows.push(["ProtocolBANKS · website: " + BRAND_WEBSITE + " · logo: " + BRAND_LOGO_URL])
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n"
}

export function leaderboardFilename(report: StrategyLeaderboard, extension: "csv" | "pdf"): string {
  const date = report.generatedAt.slice(0, 10)
  return `protocolbanks-strategy-leaderboard-${report.window}-${date}.${extension}`
}

export { PERFORMANCE_WINDOWS }
