import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { toStrategyDefinitionView, type StrategyDefinitionView } from "./definitions"
import {
  getStrategyLeaderboard,
  LEADERBOARD_DISCLAIMER,
  readEquity,
  type StrategyLeaderboard,
  type StrategyLeaderboardEntry,
} from "./leaderboard"
import {
  PERFORMANCE_METHODOLOGY,
  buildPerformanceSeries,
  computePerformanceWindows,
  isPerformanceWindow,
  type EquityPointInput,
  type PerformanceSeries,
  type PerformanceTrade,
  type PerformanceWindow,
} from "./performance"
import { strategyProfilePath } from "./definition-rules"
import { BRAND_WEBSITE } from "./report-brand"

/**
 * Public strategy profile aggregation. Platform seats reuse the P0 leaderboard
 * engine; owner definitions show the latest paper deployment (if any) with the
 * same metrics engine and honest "not ranked" labelling. Returns null for
 * private/archived/unknown definitions (the caller serves 404).
 */

export interface PublicStrategyTrade {
  openedAt: string
  closedAt: string | null
  symbol: string
  side: string
  status: string
  size: number | null
  entryPrice: number | null
  exitPrice: number | null
  pnl: number | null
  fees: number | null
  reason: string | null
}

export interface PublicStrategyProfile {
  definition: StrategyDefinitionView
  /** Performance entry for seat-backed or deployed owner definitions; null when none. */
  entry: StrategyLeaderboardEntry | null
  /** Chart-ready equity curve + monthly PnL for the selected window; null when undeployed. */
  series: PerformanceSeries | null
  /** Latest fills for the tracked deployment (newest first, capped at 12). */
  recentTrades: PublicStrategyTrade[]
  window: PerformanceWindow
  methodology: string
  disclaimer: string
  generatedAt: string
}

export interface RecentTradeRow {
  opened_at: Date | string
  closed_at: Date | string | null
  symbol: string
  side: string
  status: string
  size: unknown
  entry_price: unknown
  exit_price: unknown
  pnl: unknown
  fees: unknown
  reason: string | null
}

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function toIsoString(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString()
}

/**
 * Public projection of trade rows. Never includes ids, deployment ids or wallet
 * addresses; open trades have null pnl/exitPrice. Rows are newest first.
 */
export function mapRecentTrades(rows: readonly RecentTradeRow[], limit = 12): PublicStrategyTrade[] {
  const capped = Number.isFinite(limit) ? Math.min(50, Math.max(1, Math.round(limit))) : 12
  return [...rows]
    .sort((a, b) => new Date(toIsoString(b.opened_at)).getTime() - new Date(toIsoString(a.opened_at)).getTime())
    .slice(0, capped)
    .map((row) => ({
      openedAt: toIsoString(row.opened_at),
      closedAt: row.closed_at ? toIsoString(row.closed_at) : null,
      symbol: row.symbol,
      side: row.side,
      status: row.status,
      size: toNullableNumber(row.size),
      entryPrice: toNullableNumber(row.entry_price),
      exitPrice: toNullableNumber(row.exit_price),
      pnl: toNullableNumber(row.pnl),
      fees: toNullableNumber(row.fees),
      reason: row.reason ? row.reason.slice(0, 200) : null,
    }))
}

export interface PublicStrategyDirectoryItem {
  definition: StrategyDefinitionView
  entry: StrategyLeaderboardEntry | null
}

export const DIRECTORY_SORTS = ["recent", "performance", "forks", "name"] as const
export type DirectorySort = (typeof DIRECTORY_SORTS)[number]

export const DIRECTORY_FAMILIES = ["momentum", "mean_reversion", "funding_carry"] as const
export type DirectoryFamily = (typeof DIRECTORY_FAMILIES)[number]

export interface PublicStrategyDirectory {
  generatedAt: string
  window: PerformanceWindow
  q: string
  family: DirectoryFamily | null
  sort: DirectorySort
  total: number
  items: PublicStrategyDirectoryItem[]
}

export interface DirectoryQueryInput {
  window?: string | null
  q?: string | null
  family?: string | null
  sort?: string | null
  limit?: number | string | null
}

export function parseDirectoryQuery(input: DirectoryQueryInput = {}): {
  window: PerformanceWindow
  q: string
  family: DirectoryFamily | null
  sort: DirectorySort
  limit: number
} {
  const window: PerformanceWindow = isPerformanceWindow(input.window) ? input.window : "30d"
  const q = typeof input.q === "string" ? input.q.trim().slice(0, 80) : ""
  const family = (DIRECTORY_FAMILIES as readonly string[]).includes(input.family ?? "")
    ? (input.family as DirectoryFamily)
    : null
  const sort = (DIRECTORY_SORTS as readonly string[]).includes(input.sort ?? "")
    ? (input.sort as DirectorySort)
    : "recent"
  const rawLimit =
    input.limit === null || input.limit === undefined || input.limit === ""
      ? Number.NaN
      : Number(input.limit)
  const limit = Number.isFinite(rawLimit) ? Math.min(60, Math.max(1, Math.round(rawLimit))) : 48
  return { window, q, family, sort, limit }
}

/** Pure ordering used by the directory page and API. Items without performance go last. */
export function sortPublicDirectoryItems(
  items: PublicStrategyDirectoryItem[],
  sort: DirectorySort,
): PublicStrategyDirectoryItem[] {
  const list = [...items]
  switch (sort) {
    case "name":
      return list.sort((a, b) => a.definition.name.localeCompare(b.definition.name))
    case "forks":
      return list.sort(
        (a, b) =>
          b.definition.forks - a.definition.forks ||
          b.definition.revisionCount - a.definition.revisionCount ||
          a.definition.name.localeCompare(b.definition.name),
      )
    case "performance":
      return list.sort((a, b) => {
        const aScore = a.entry?.metrics.riskAdjustedScore ?? null
        const bScore = b.entry?.metrics.riskAdjustedScore ?? null
        if (aScore === null && bScore === null) {
          return b.definition.updatedAt.localeCompare(a.definition.updatedAt)
        }
        if (aScore === null) return 1
        if (bScore === null) return -1
        if (bScore !== aScore) return bScore - aScore
        const aRoi = a.entry?.metrics.roiPct ?? -Infinity
        const bRoi = b.entry?.metrics.roiPct ?? -Infinity
        if (bRoi !== aRoi) return bRoi - aRoi
        return b.definition.updatedAt.localeCompare(a.definition.updatedAt)
      })
    default:
      return list.sort((a, b) => b.definition.updatedAt.localeCompare(a.definition.updatedAt))
  }
}

interface OwnerDefinitionInput {
  id: string
  slug: string
  owner_address: string
  name: string
  summary: string | null
  thesis: string | null
  family: string
  version: number
}

export function strategyProfileFilename(
  slug: string,
  window: PerformanceWindow,
  generatedAt: string,
  extension: "csv" | "pdf",
): string {
  const date = generatedAt.slice(0, 10)
  return `protocolbanks-strategy-${slug}-${window}-${date}.${extension}`
}

/**
 * Build performance entries for owner definitions from each definition's most
 * recent paper/live deployment. Batched (4 queries total) so both the single
 * profile page and the public directory reuse the same computation.
 */
async function buildOwnerDeploymentEntries(
  definitions: OwnerDefinitionInput[],
  window: PerformanceWindow,
  now: Date,
): Promise<Map<string, StrategyLeaderboardEntry>> {
  const result = new Map<string, StrategyLeaderboardEntry>()
  if (!definitions.length) return result

  const definitionById = new Map(definitions.map((definition) => [definition.id, definition]))
  const deployments = await prisma.strategyDeployment.findMany({
    where: { definition_id: { in: definitions.map((definition) => definition.id) } },
    orderBy: { created_at: "desc" },
    select: {
      id: true,
      definition_id: true,
      definition_version: true,
      wallet_address: true,
      candidate_id: true,
      family: true,
      stage: true,
      status: true,
      budget_usd: true,
      started_at: true,
    },
  })

  const latestByDefinition = new Map<string, (typeof deployments)[number]>()
  for (const deployment of deployments) {
    if (!deployment.definition_id || latestByDefinition.has(deployment.definition_id)) continue
    const definition = definitionById.get(deployment.definition_id)
    if (!definition) continue
    // Only count deployments owned by the definition owner.
    if (deployment.wallet_address.toLowerCase() !== definition.owner_address.toLowerCase()) continue
    latestByDefinition.set(deployment.definition_id, deployment)
  }
  if (!latestByDefinition.size) return result

  const latestDeployments = [...latestByDefinition.values()]
  const deploymentIds = latestDeployments.map((deployment) => deployment.id)
  const activeWallets = [
    ...new Set(
      latestDeployments
        .filter((deployment) => deployment.status === "active")
        .map((deployment) => deployment.wallet_address.toLowerCase()),
    ),
  ]

  const [trades, accounts] = await Promise.all([
    prisma.tradeRecord.findMany({
      where: { strategy_deployment_id: { in: deploymentIds } },
      select: {
        id: true,
        strategy_deployment_id: true,
        status: true,
        pnl: true,
        fees: true,
        opened_at: true,
        closed_at: true,
      },
    }),
    activeWallets.length
      ? prisma.tradingAccount.findMany({
          where: { wallet_address: { in: activeWallets } },
          select: { wallet_address: true, state_json: true },
        })
      : Promise.resolve([] as Array<{ wallet_address: string; state_json: unknown }>),
  ])

  const accountMap = new Map(
    accounts.map((account) => [account.wallet_address.toLowerCase(), account]),
  )
  const tradesByDeployment = new Map<string, typeof trades>()
  for (const trade of trades) {
    if (!trade.strategy_deployment_id) continue
    const list = tradesByDeployment.get(trade.strategy_deployment_id) ?? []
    list.push(trade)
    tradesByDeployment.set(trade.strategy_deployment_id, list)
  }

  for (const [definitionId, deployment] of latestByDefinition) {
    const definition = definitionById.get(definitionId)
    if (!definition) continue
    const deploymentTrades = tradesByDeployment.get(deployment.id) ?? []
    const closedTrades: PerformanceTrade[] = deploymentTrades
      .filter((trade) => trade.status === "closed")
      .map((trade) => ({
        id: trade.id,
        pnl: trade.pnl,
        fees: trade.fees,
        openedAt: trade.opened_at,
        closedAt: trade.closed_at ?? trade.opened_at,
      }))
    const budgetUsd =
      Number.isFinite(deployment.budget_usd) && deployment.budget_usd > 0
        ? deployment.budget_usd
        : 500
    // Only an active deployment owns the wallet's current paper equity curve;
    // ended deployments fall back to their realized-trade curve.
    const equity: EquityPointInput[] =
      deployment.status === "active"
        ? readEquity(accountMap.get(deployment.wallet_address.toLowerCase())?.state_json)
        : []
    const windows = computePerformanceWindows({
      trades: closedTrades,
      equity,
      startingEquity: budgetUsd,
      now,
    })
    const metrics = windows[window]
    const stage = deployment.stage ?? "paper"
    const version = deployment.definition_version ?? definition.version

    result.set(definitionId, {
      id: deployment.id,
      rank: null,
      ranked: false,
      unrankedReason: "owner definition — not in the platform competition",
      name: definition.name,
      definitionId: definition.id,
      definitionSlug: definition.slug,
      profileUrl: `${BRAND_WEBSITE}/strategy/${definition.slug}`,
      candidateId: deployment.candidate_id,
      candidateName: `${definition.name} · v${version}`,
      deploymentId: deployment.id,
      provider: "owner",
      model: `v${version}`,
      family: deployment.family ?? definition.family,
      stage,
      mode: stage === "live" ? "live" : "paper",
      status: deployment.status,
      promotionStatus: "none",
      proposalSource: "definition",
      paramsLabel: `${definition.family} · v${version}`,
      rationale: definition.summary,
      hypothesis: definition.thesis,
      statedConfidence: null,
      budgetUsd,
      startedAt: deployment.started_at.toISOString(),
      openTrades: deploymentTrades.filter((trade) => trade.status === "open").length,
      verifiable: false,
      metrics,
      windows,
    })
  }
  return result
}

interface ProfileSeriesRow {
  id: string
  owner_address: string
  competition_seat_id: string | null
}

async function buildSeriesForDefinition(
  row: ProfileSeriesRow,
  window: PerformanceWindow,
  now: Date,
): Promise<PerformanceSeries> {
  const closedSelect = {
    id: true,
    pnl: true,
    fees: true,
    opened_at: true,
    closed_at: true,
  } as const

  if (row.owner_address.toLowerCase() === "platform") {
    if (!row.competition_seat_id) {
      return buildPerformanceSeries({ trades: [], window, now })
    }
    const seat = await prisma.strategyCompetitionSeat.findUnique({
      where: { id: row.competition_seat_id },
      select: { deployment_id: true, wallet_address: true, budget_usd: true },
    })
    if (!seat) return buildPerformanceSeries({ trades: [], window, now })
    const [trades, account] = await Promise.all([
      prisma.tradeRecord.findMany({
        where: { strategy_deployment_id: seat.deployment_id, status: "closed" },
        select: closedSelect,
      }),
      prisma.tradingAccount.findUnique({
        where: { wallet_address: seat.wallet_address },
        select: { state_json: true },
      }),
    ])
    return buildPerformanceSeries({
      trades: trades.map((trade) => ({
        id: trade.id,
        pnl: trade.pnl,
        fees: trade.fees,
        openedAt: trade.opened_at,
        closedAt: trade.closed_at ?? trade.opened_at,
      })),
      equity: readEquity(account?.state_json),
      startingEquity: seat.budget_usd > 0 ? seat.budget_usd : 500,
      window,
      now,
      maxPoints: 90,
    })
  }

  const deployment = await prisma.strategyDeployment.findFirst({
    where: {
      definition_id: row.id,
      wallet_address: row.owner_address.toLowerCase(),
      status: { in: ["active", "paused", "ended"] },
    },
    orderBy: { created_at: "desc" },
    select: { id: true, status: true, wallet_address: true, budget_usd: true },
  })
  if (!deployment) return buildPerformanceSeries({ trades: [], window, now })
  const [trades, account] = await Promise.all([
    prisma.tradeRecord.findMany({
      where: { strategy_deployment_id: deployment.id, status: "closed" },
      select: closedSelect,
    }),
    deployment.status === "active"
      ? prisma.tradingAccount.findUnique({
          where: { wallet_address: deployment.wallet_address.toLowerCase() },
          select: { state_json: true },
        })
      : Promise.resolve(null),
  ])
  return buildPerformanceSeries({
    trades: trades.map((trade) => ({
      id: trade.id,
      pnl: trade.pnl,
      fees: trade.fees,
      openedAt: trade.opened_at,
      closedAt: trade.closed_at ?? trade.opened_at,
    })),
    equity: deployment.status === "active" ? readEquity(account?.state_json) : [],
    startingEquity: deployment.budget_usd > 0 ? deployment.budget_usd : 500,
    window,
    now,
    maxPoints: 90,
  })
}

export async function getPublicStrategyProfile(
  slug: string,
  options: { window?: string | null; now?: Date } = {},
): Promise<PublicStrategyProfile | null> {
  const now = options.now ?? new Date()
  const window: PerformanceWindow = isPerformanceWindow(options.window) ? options.window : "30d"
  const row = await prisma.strategyDefinition.findUnique({
    where: { slug },
    include: {
      forkedFrom: { select: { id: true, slug: true, name: true } },
      _count: { select: { forks: true, revisions: true } },
    },
  })
  if (!row || row.status !== "active") return null
  if (row.visibility !== "public" && row.visibility !== "unlisted") return null

  const definition = toStrategyDefinitionView(row, null)
  let entry: StrategyLeaderboardEntry | null = null
  if (row.owner_address.toLowerCase() === "platform") {
    if (row.competition_seat_id) {
      const board = await getStrategyLeaderboard({ window, sort: "score", limit: 200, now })
      entry =
        board.entries.find(
          (item) => item.definitionId === row.id || item.definitionSlug === row.slug,
        ) ?? null
    }
  } else {
    const entries = await buildOwnerDeploymentEntries(
      [
        {
          id: row.id,
          slug: row.slug,
          owner_address: row.owner_address,
          name: row.name,
          summary: row.summary,
          thesis: row.thesis,
          family: row.family,
          version: row.version,
        },
      ],
      window,
      now,
    )
    entry = entries.get(row.id) ?? null
  }

  const profileRow = {
    id: row.id,
    owner_address: row.owner_address,
    competition_seat_id: row.competition_seat_id,
  }
  const [series, recentTrades] = entry
    ? await Promise.all([
        buildSeriesForDefinition(profileRow, window, now),
        buildRecentTradesForDefinition(profileRow),
      ])
    : [null, [] as PublicStrategyTrade[]]

  return {
    definition,
    entry,
    series,
    recentTrades,
    window,
    methodology: PERFORMANCE_METHODOLOGY,
    disclaimer: LEADERBOARD_DISCLAIMER,
    generatedAt: now.toISOString(),
  }
}

async function resolveProfileDeploymentId(row: ProfileSeriesRow): Promise<string | null> {
  if (row.owner_address.toLowerCase() === "platform") {
    if (!row.competition_seat_id) return null
    const seat = await prisma.strategyCompetitionSeat.findUnique({
      where: { id: row.competition_seat_id },
      select: { deployment_id: true },
    })
    return seat?.deployment_id ?? null
  }
  const deployment = await prisma.strategyDeployment.findFirst({
    where: {
      definition_id: row.id,
      wallet_address: row.owner_address.toLowerCase(),
      status: { in: ["active", "paused", "ended"] },
    },
    orderBy: { created_at: "desc" },
    select: { id: true },
  })
  return deployment?.id ?? null
}

async function buildRecentTradesForDefinition(
  row: ProfileSeriesRow,
): Promise<PublicStrategyTrade[]> {
  const deploymentId = await resolveProfileDeploymentId(row)
  if (!deploymentId) return []
  const rows = await prisma.tradeRecord.findMany({
    where: { strategy_deployment_id: deploymentId },
    orderBy: { opened_at: "desc" },
    take: 12,
    select: {
      opened_at: true,
      closed_at: true,
      symbol: true,
      side: true,
      status: true,
      size: true,
      entry_price: true,
      exit_price: true,
      pnl: true,
      fees: true,
      reason: true,
    },
  })
  return mapRecentTrades(rows)
}

/**
 * Public directory of active public owner definitions (platform seats live on
 * the leaderboard instead). Includes the latest paper deployment entry when
 * one exists; private/unlisted definitions are never listed.
 */
export async function listPublicStrategyDirectory(
  options: DirectoryQueryInput & { now?: Date } = {},
): Promise<PublicStrategyDirectory> {
  const now = options.now ?? new Date()
  const query = parseDirectoryQuery(options)
  const where: Prisma.StrategyDefinitionWhereInput = {
    visibility: "public",
    status: "active",
    owner_address: { not: "platform" },
    ...(query.family ? { family: query.family } : {}),
    ...(query.q
      ? {
          OR: [
            { name: { contains: query.q, mode: "insensitive" } },
            { summary: { contains: query.q, mode: "insensitive" } },
            { thesis: { contains: query.q, mode: "insensitive" } },
          ],
        }
      : {}),
  }
  const [rows, total] = await Promise.all([
    prisma.strategyDefinition.findMany({
      where,
      orderBy: { updated_at: "desc" },
      take: 200,
      include: {
        forkedFrom: { select: { id: true, slug: true, name: true } },
        _count: { select: { forks: true, revisions: true } },
      },
    }),
    prisma.strategyDefinition.count({ where }),
  ])
  const entries = await buildOwnerDeploymentEntries(
    rows.map((row) => ({
      id: row.id,
      slug: row.slug,
      owner_address: row.owner_address,
      name: row.name,
      summary: row.summary,
      thesis: row.thesis,
      family: row.family,
      version: row.version,
    })),
    query.window,
    now,
  )
  const items = sortPublicDirectoryItems(
    rows.map((row) => ({
      definition: toStrategyDefinitionView(row, null),
      entry: entries.get(row.id) ?? null,
    })),
    query.sort,
  ).slice(0, query.limit)
  return {
    generatedAt: now.toISOString(),
    window: query.window,
    q: query.q,
    family: query.family,
    sort: query.sort,
    total,
    items,
  }
}

/**
 * Single-strategy branded report, built from the same report shape as the
 * leaderboard exports. Returns null when there is no deployment record.
 */
export function profileToReport(profile: PublicStrategyProfile): StrategyLeaderboard | null {
  if (!profile.entry) return null
  return {
    generatedAt: profile.generatedAt,
    window: profile.window,
    sort: "score",
    methodology: profile.methodology,
    disclaimer: profile.disclaimer,
    entries: [profile.entry],
  }
}

export function strategyProfileUrl(slug: string): string {
  return strategyProfilePath(slug)
}

/**
 * Lightweight visibility check used by the middleware HEAD probe so missing,
 * private or archived strategy profiles return a real HTTP 404 instead of a
 * streamed 200 not-found UI (the root layout has a loading boundary).
 */
export async function isPublicStrategySlug(slug: string): Promise<boolean> {
  if (!slug) return false
  const row = await prisma.strategyDefinition.findFirst({
    where: { slug, status: "active", visibility: { in: ["public", "unlisted"] } },
    select: { id: true },
  })
  return Boolean(row)
}
