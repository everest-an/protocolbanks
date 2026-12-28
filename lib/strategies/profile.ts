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
  computePerformanceWindows,
  isPerformanceWindow,
  type EquityPointInput,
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

export interface PublicStrategyProfile {
  definition: StrategyDefinitionView
  /** Performance entry for seat-backed or deployed owner definitions; null when none. */
  entry: StrategyLeaderboardEntry | null
  window: PerformanceWindow
  methodology: string
  disclaimer: string
  generatedAt: string
}

export interface PublicStrategyDirectoryItem {
  definition: StrategyDefinitionView
  entry: StrategyLeaderboardEntry | null
}

export interface PublicStrategyDirectory {
  generatedAt: string
  window: PerformanceWindow
  items: PublicStrategyDirectoryItem[]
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

  return {
    definition,
    entry,
    window,
    methodology: PERFORMANCE_METHODOLOGY,
    disclaimer: LEADERBOARD_DISCLAIMER,
    generatedAt: now.toISOString(),
  }
}

/**
 * Public directory of active public owner definitions (platform seats live on
 * the leaderboard instead). Includes the latest paper deployment entry when
 * one exists; private/unlisted definitions are never listed.
 */
export async function listPublicStrategyDirectory(
  options: { window?: string | null; limit?: number | string | null; now?: Date } = {},
): Promise<PublicStrategyDirectory> {
  const now = options.now ?? new Date()
  const window: PerformanceWindow = isPerformanceWindow(options.window) ? options.window : "30d"
  const rawLimit =
    options.limit === null || options.limit === undefined || options.limit === ""
      ? Number.NaN
      : Number(options.limit)
  const limit = Number.isFinite(rawLimit) ? Math.min(60, Math.max(1, Math.round(rawLimit))) : 48
  const rows = await prisma.strategyDefinition.findMany({
    where: { visibility: "public", status: "active", owner_address: { not: "platform" } },
    orderBy: { updated_at: "desc" },
    take: limit,
    include: {
      forkedFrom: { select: { id: true, slug: true, name: true } },
      _count: { select: { forks: true, revisions: true } },
    },
  })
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
    window,
    now,
  )
  return {
    generatedAt: now.toISOString(),
    window,
    items: rows.map((row) => ({
      definition: toStrategyDefinitionView(row, null),
      entry: entries.get(row.id) ?? null,
    })),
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
