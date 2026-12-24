import { createHash } from "node:crypto"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { sanitizeUntrustedText } from "@/lib/security/prompt-safety"
import type { StrategyCandidateView, StrategySubmissionInput, StrategyType } from "./types"

const GITHUB_API = "https://api.github.com"

interface GitHubRepo {
  full_name: string
  html_url: string
  name: string
  description: string | null
  license: { spdx_id?: string | null } | null
  stargazers_count: number
  language: string | null
  topics?: string[]
}

export interface IntakeResult {
  candidate: StrategyCandidateView
  duplicate: boolean
}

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
    status: row.status as StrategyCandidateView["status"],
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

function parseGitHubRepo(url: URL): { owner: string; repo: string } | null {
  if (url.hostname !== "github.com" && url.hostname !== "www.github.com") return null
  const parts = url.pathname.split("/").filter(Boolean)
  if (parts.length < 2) return null
  const owner = parts[0]
  const repo = parts[1].replace(/\.git$/i, "")
  if (!/^[A-Za-z0-9_.-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(repo)) return null
  return { owner, repo }
}

function isTwitter(url: URL): boolean {
  return ["x.com", "www.x.com", "twitter.com", "www.twitter.com", "mobile.twitter.com"].includes(
    url.hostname,
  )
}

function normalizeUrl(url: URL): string {
  const copy = new URL(url.toString())
  copy.hash = ""
  copy.search = ""
  if (copy.pathname.endsWith("/")) copy.pathname = copy.pathname.slice(0, -1)
  return copy.toString()
}

async function fetchGitHubRepo(
  owner: string,
  repo: string,
): Promise<GitHubRepo | null> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "protocolbanks-strategy-lab",
  }
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 12_000)
  try {
    const response = await fetch(`${GITHUB_API}/repos/${owner}/${repo}`, {
      headers,
      signal: controller.signal,
      cache: "no-store",
    })
    if (!response.ok) return null
    return (await response.json()) as GitHubRepo
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

function tagsFromText(text: string): string[] {
  const lower = text.toLowerCase()
  const keywords = [
    "hyperliquid",
    "funding",
    "momentum",
    "mean-reversion",
    "arbitrage",
    "market-making",
    "perpetuals",
    "futures",
    "backtest",
    "quant",
    "bot",
    "strategy",
  ]
  return keywords.filter((keyword) => lower.includes(keyword)).slice(0, 12)
}

export async function submitStrategy(
  submittedBy: string,
  input: StrategySubmissionInput,
): Promise<IntakeResult> {
  let url: URL
  try {
    url = new URL(input.url)
  } catch {
    throw new Error("Enter a valid URL")
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Only http(s) URLs are accepted")
  }
  if (url.hostname === "localhost" || url.hostname.endsWith(".local")) {
    throw new Error("Local URLs are not accepted")
  }

  const gitHub = parseGitHubRepo(url)
  const sourceType = gitHub ? "github" : isTwitter(url) ? "x" : "manual"
  const normalized = normalizeUrl(url)
  const strategyType: StrategyType =
    input.strategyType ?? (gitHub ? "code" : "logic")

  let sourceKey: string
  let name = sanitizeUntrustedText(input.name ?? "", 160)
  let summary = sanitizeUntrustedText(input.notes ?? "", 1000) || null
  let license: string | null = "NOASSERTION"
  let stars: number | null = null
  let language: string | null = null
  let tags: string[] = []
  let metadata: Record<string, unknown> = {
    submitted_via: "strategy_lab",
    needs_sandbox: strategyType === "code",
  }

  if (gitHub) {
    sourceKey = `github:${gitHub.owner.toLowerCase()}/${gitHub.repo.toLowerCase()}`
    const repo = await fetchGitHubRepo(gitHub.owner, gitHub.repo)
    if (repo) {
      name = name || sanitizeUntrustedText(repo.full_name, 160)
      summary = summary || sanitizeUntrustedText(repo.description ?? "", 500) || null
      license = repo.license?.spdx_id ?? "NOASSERTION"
      stars = repo.stargazers_count
      language = repo.language
      tags = (repo.topics ?? []).map((topic) => topic.toLowerCase()).slice(0, 12)
      metadata = {
        ...metadata,
        github_id: repo.full_name,
        html_url: repo.html_url,
        default_branch: null,
        metadata_source: "github_api",
      }
    } else {
      name = name || `${gitHub.owner}/${gitHub.repo}`
      metadata = { ...metadata, metadata_source: "unavailable" }
    }
  } else if (isTwitter(url)) {
    const statusId = url.pathname.match(/\/status\/(\d+)/)?.[1]
    sourceKey = statusId ? `x:${statusId}` : `manual:${hashUrl(normalized)}`
    name = name || "X strategy link"
    tags = tagsFromText(`${name} ${summary ?? ""}`)
    metadata = { ...metadata, requires_logic_reproduction: true }
  } else {
    sourceKey = `manual:${hashUrl(normalized)}`
    name = name || url.hostname
    tags = tagsFromText(`${name} ${summary ?? ""}`)
    metadata = { ...metadata, requires_logic_reproduction: true }
  }

  const existing = await prisma.strategyCandidate.findUnique({ where: { source_key: sourceKey } })
  if (existing) {
    return { candidate: asView(existing), duplicate: true }
  }

  const created = await prisma.strategyCandidate.create({
    data: {
      source_key: sourceKey,
      source_type: sourceType,
      source_url: normalized,
      name,
      summary,
      license,
      stars,
      language,
      strategy_type: strategyType,
      status: "discovered",
      tags,
      submitted_by: submittedBy.toLowerCase(),
      metadata: metadata as Prisma.InputJsonValue,
    },
  })

  return { candidate: asView(created), duplicate: false }
}

function hashUrl(url: string): string {
  return createHash("sha256").update(url.toLowerCase()).digest("hex").slice(0, 20)
}
