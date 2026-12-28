import { prisma } from "@/lib/prisma"
import type {
  StrategyCandidateView,
  StrategyCatalog,
  StrategyCounts,
  StrategyStatus,
} from "./types"

const STATUSES: StrategyStatus[] = [
  "discovered",
  "screened",
  "paper",
  "shadow",
  "live",
  "rejected",
  "archived",
]

function asView(row: {
  id: string
  name: string
  summary: string | null
  source_type: string
  source_url: string
  license: string | null
  stars: number | null
  language: string | null
  strategy_type: string
  status: string
  validation_status: string
  validation_summary: unknown
  runtime_supported: boolean
  tags: string[]
  discovered_at: Date
  last_seen_at: Date
}): StrategyCandidateView {
  return {
    id: row.id,
    name: row.name,
    summary: row.summary,
    sourceType: row.source_type as StrategyCandidateView["sourceType"],
    sourceUrl: row.source_url,
    license: row.license,
    stars: row.stars,
    language: row.language,
    strategyType: row.strategy_type as StrategyCandidateView["strategyType"],
    status: row.status as StrategyStatus,
    validationStatus: row.validation_status as StrategyCandidateView["validationStatus"],
    validationSummary:
      row.validation_summary && typeof row.validation_summary === "object"
        ? (row.validation_summary as Record<string, unknown>)
        : null,
    runtimeSupported: row.runtime_supported,
    tags: row.tags,
    discoveredAt: row.discovered_at.toISOString(),
    lastSeenAt: row.last_seen_at.toISOString(),
  }
}

export async function getStrategyCatalog(options?: {
  status?: string
  q?: string
  limit?: number
}): Promise<StrategyCatalog> {
  const limit = Math.min(100, Math.max(1, options?.limit ?? 50))
  const status = options?.status && STATUSES.includes(options.status as StrategyStatus)
    ? options.status
    : undefined
  const q = options?.q?.trim().slice(0, 120)

  // Definition-backed candidates are deployment provenance, not discovery
  // entries; keep them out of the shared catalog so private definitions never
  // leak into another user's Strategy Lab.
  const where = {
    source_type: { not: "definition" },
    ...(status ? { status } : {}),
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" as const } },
            { summary: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  }

  const [rows, grouped] = await Promise.all([
    prisma.strategyCandidate.findMany({
      where,
      orderBy: [{ status: "asc" }, { discovered_at: "desc" }],
      take: limit,
      select: {
        id: true,
        name: true,
        summary: true,
        source_type: true,
        source_url: true,
        license: true,
        stars: true,
        language: true,
        strategy_type: true,
        status: true,
        validation_status: true,
        validation_summary: true,
        runtime_supported: true,
        tags: true,
        discovered_at: true,
        last_seen_at: true,
      },
    }),
    prisma.strategyCandidate.groupBy({
      by: ["status"],
      where: { source_type: { not: "definition" } },
      _count: { _all: true },
    }),
  ])

  const counts: StrategyCounts = {
    discovered: 0,
    screened: 0,
    paper: 0,
    shadow: 0,
    live: 0,
    rejected: 0,
    archived: 0,
  }
  for (const group of grouped) {
    if (group.status in counts) {
      counts[group.status as StrategyStatus] = group._count._all
    }
  }

  return {
    counts,
    candidates: rows.map(asView),
  }
}
