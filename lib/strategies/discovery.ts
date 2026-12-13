import { prisma } from "@/lib/prisma"

/**
 * Discovery only. This module reads public GitHub metadata and stores
 * provenance. It never clones a repository, installs dependencies, or runs
 * any code. Execution belongs to the isolated strategy worker (a later phase).
 */

const GITHUB_API = "https://api.github.com"
const USER_AGENT = "protocolbanks-strategy-lab"
const SEARCH_QUERIES = [
  "hyperliquid trading strategy",
  "funding rate arbitrage bot",
  "crypto momentum trading bot",
  "quantitative trading strategy python",
  "algorithmic trading backtest perpetuals",
  "market making bot crypto",
  "trend following trading strategy",
  "donchian breakout strategy",
  "pairs trading statistical arbitrage",
  "volatility targeting portfolio",
]

interface GitHubLicense {
  spdx_id?: string | null
}

interface GitHubRepo {
  id: number
  full_name: string
  html_url: string
  name: string
  description: string | null
  license: GitHubLicense | null
  stargazers_count: number
  language: string | null
  topics?: string[]
  default_branch?: string
  pushed_at?: string | null
  updated_at?: string | null
  archived?: boolean
  fork?: boolean
  open_issues_count?: number
}

interface GitHubSearchResponse {
  total_count: number
  incomplete_results: boolean
  items: GitHubRepo[]
}

export interface DiscoveryResult {
  queries: number
  found: number
  upserted: number
  errors: string[]
}

function githubHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": USER_AGENT,
  }
  const token = process.env.GITHUB_TOKEN
  if (token) headers.Authorization = `Bearer ${token}`
  return headers
}

async function githubJson<T>(url: string): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15_000)
  try {
    const response = await fetch(url, {
      headers: githubHeaders(),
      signal: controller.signal,
      cache: "no-store",
    })
    if (!response.ok) {
      const remaining = response.headers.get("x-ratelimit-remaining")
      throw new Error(
        `GitHub ${response.status}${remaining ? ` (remaining ${remaining})` : ""}`,
      )
    }
    return (await response.json()) as T
  } finally {
    clearTimeout(timer)
  }
}

function inferTags(repo: GitHubRepo): string[] {
  const text = `${repo.name} ${repo.description ?? ""} ${(repo.topics ?? []).join(" ")}`.toLowerCase()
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
  const hits = keywords.filter((keyword) => text.includes(keyword))
  const topics = (repo.topics ?? []).map((topic) => topic.toLowerCase()).slice(0, 8)
  return [...new Set([...hits, ...topics])].slice(0, 12)
}

async function upsertRepo(repo: GitHubRepo): Promise<void> {
  const sourceKey = `github:${repo.full_name.toLowerCase()}`
  const summary = (repo.description ?? "").slice(0, 500) || null
  const tags = inferTags(repo)
  const metadata = {
    github_id: repo.id,
    html_url: repo.html_url,
    default_branch: repo.default_branch ?? null,
    pushed_at: repo.pushed_at ?? null,
    updated_at: repo.updated_at ?? null,
    archived: repo.archived ?? false,
    fork: repo.fork ?? false,
    open_issues_count: repo.open_issues_count ?? 0,
  }

  await prisma.strategyCandidate.upsert({
    where: { source_key: sourceKey },
    create: {
      source_key: sourceKey,
      source_type: "github",
      source_url: repo.html_url,
      name: repo.full_name,
      summary,
      license: repo.license?.spdx_id ?? "NOASSERTION",
      stars: repo.stargazers_count,
      language: repo.language,
      strategy_type: "code",
      status: "discovered",
      tags,
      metadata,
    },
    // Never move an existing candidate backwards in the pipeline.
    update: {
      name: repo.full_name,
      summary,
      license: repo.license?.spdx_id ?? "NOASSERTION",
      stars: repo.stargazers_count,
      language: repo.language,
      tags,
      last_seen_at: new Date(),
      metadata,
    },
  })
}

export async function discoverGitHubStrategies(): Promise<DiscoveryResult> {
  const seen = new Set<string>()
  const repos: GitHubRepo[] = []
  const errors: string[] = []

  for (const query of SEARCH_QUERIES) {
    const url = `${GITHUB_API}/search/repositories?q=${encodeURIComponent(
      `${query} stars:>=3`,
    )}&sort=stars&order=desc&per_page=10`
    try {
      const result = await githubJson<GitHubSearchResponse>(url)
      for (const repo of result.items ?? []) {
        if (repo.fork || repo.archived) continue
        if (seen.has(repo.id.toString())) continue
        seen.add(repo.id.toString())
        repos.push(repo)
      }
    } catch (error) {
      errors.push(
        `${query}: ${error instanceof Error ? error.message : "request failed"}`,
      )
    }
  }

  let upserted = 0
  for (const repo of repos) {
    try {
      await upsertRepo(repo)
      upserted += 1
    } catch (error) {
      errors.push(
        `${repo.full_name}: ${error instanceof Error ? error.message : "upsert failed"}`,
      )
    }
  }

  return {
    queries: SEARCH_QUERIES.length,
    found: repos.length,
    upserted,
    errors,
  }
}
