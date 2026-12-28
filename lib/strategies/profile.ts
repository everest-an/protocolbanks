import { prisma } from "@/lib/prisma"
import { toStrategyDefinitionView, type StrategyDefinitionView } from "./definitions"
import {
  getStrategyLeaderboard,
  type StrategyLeaderboard,
  type StrategyLeaderboardEntry,
} from "./leaderboard"
import { PERFORMANCE_METHODOLOGY, isPerformanceWindow, type PerformanceWindow } from "./performance"
import { LEADERBOARD_DISCLAIMER } from "./leaderboard"
import { strategyProfilePath } from "./definition-rules"

/**
 * Public strategy profile aggregation. Reuses the P0 leaderboard engine for
 * performance so a profile and the leaderboard can never disagree, and returns
 * null for private/archived/unknown definitions (the caller serves 404).
 */

export interface PublicStrategyProfile {
  definition: StrategyDefinitionView
  /** Leaderboard entry for seat-backed strategies; null when no active seat. */
  entry: StrategyLeaderboardEntry | null
  window: PerformanceWindow
  methodology: string
  disclaimer: string
  generatedAt: string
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
      _count: { select: { forks: true } },
    },
  })
  if (!row || row.status !== "active") return null
  if (row.visibility !== "public" && row.visibility !== "unlisted") return null

  const definition = toStrategyDefinitionView(row, null)
  let entry: StrategyLeaderboardEntry | null = null
  if (row.owner_address.toLowerCase() === "platform" && row.competition_seat_id) {
    const board = await getStrategyLeaderboard({ window, sort: "score", limit: 200, now })
    entry =
      board.entries.find(
        (item) => item.definitionId === row.id || item.definitionSlug === row.slug,
      ) ?? null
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
 * Single-strategy branded report, built from the same report shape as the
 * leaderboard exports. Returns null when there is no active performance record.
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
