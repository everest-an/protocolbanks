import type { Metadata } from "next"
import Link from "next/link"
import { ArrowUpRight, FlaskConical, ShieldCheck } from "lucide-react"
import { OG_IMAGE } from "@/lib/seo"
import {
  DIRECTORY_FAMILIES,
  DIRECTORY_SORTS,
  listPublicStrategyDirectory,
  parseDirectoryQuery,
  type DirectoryFamily,
  type DirectorySort,
  type PublicStrategyDirectory,
} from "@/lib/strategies/profile"
import { PERFORMANCE_WINDOWS, type PerformanceWindow } from "@/lib/strategies/performance"
import { LEADERBOARD_DISCLAIMER } from "@/lib/strategies/leaderboard"
import { PERFORMANCE_METHODOLOGY } from "@/lib/strategies/performance"

export const dynamic = "force-dynamic"

const BASE_URL = "https://www.protocolbanks.com"

export const metadata: Metadata = {
  title: "Strategy Directory — ProtocolBANKS",
  description:
    "Public strategy definitions published by builders: thesis, parameters, paper performance and forkable copies. Private and unlisted strategies never appear here. No wallet addresses. Not investment advice.",
  alternates: { canonical: `${BASE_URL}/strategy` },
  openGraph: {
    images: [OG_IMAGE],
    title: "Strategy Directory — ProtocolBANKS",
    description:
      "Public strategy definitions from builders with server-computed paper performance, parameters and definition-only forks.",
    url: `${BASE_URL}/strategy`,
    type: "website",
  },
}

const WINDOW_LABELS: Record<PerformanceWindow, string> = {
  "7d": "7D",
  "30d": "30D",
  "90d": "90D",
  "180d": "180D",
  all: "ALL",
}

const FAMILY_LABELS: Record<DirectoryFamily, string> = {
  momentum: "Momentum",
  mean_reversion: "Mean reversion",
  funding_carry: "Funding carry",
}

const SORT_LABELS: Record<DirectorySort, string> = {
  recent: "Recently updated",
  performance: "Performance (risk-adjusted)",
  forks: "Most forked",
  name: "Name A–Z",
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

function directoryHref(params: {
  window: PerformanceWindow
  q: string
  family: DirectoryFamily | null
  sort: DirectorySort
}): string {
  const sp = new URLSearchParams()
  if (params.window !== "30d") sp.set("window", params.window)
  if (params.q) sp.set("q", params.q)
  if (params.family) sp.set("family", params.family)
  if (params.sort !== "recent") sp.set("sort", params.sort)
  const query = sp.toString()
  return query ? `/strategy?${query}` : "/strategy"
}

function fmtUsd(value: number): string {
  const abs = Math.abs(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return value < 0 ? `-$${abs}` : `$${abs}`
}

function fmtPct(value: number | null, digits = 2): string {
  if (value === null || !Number.isFinite(value)) return "—"
  return `${value < 0 ? "-" : ""}${Math.abs(value).toFixed(digits)}%`
}

function fmtNum(value: number | null, digits = 2): string {
  if (value === null || !Number.isFinite(value)) return "—"
  return value.toFixed(digits)
}

function tone(value: number | null): string {
  if (value === null || !Number.isFinite(value) || value === 0) return "text-[#111111]"
  return value > 0 ? "text-[#2E7D32]" : "text-[#B42318]"
}

export default async function StrategyDirectoryPage({
  searchParams,
}: {
  searchParams: SearchParams
}) {
  const raw = await searchParams
  const query = parseDirectoryQuery({
    window: first(raw.window),
    q: first(raw.q),
    family: first(raw.family),
    sort: first(raw.sort),
    limit: 60,
  })
  const window = query.window
  const filtered = Boolean(query.q || query.family)

  let directory: PublicStrategyDirectory | null = null
  try {
    directory = await listPublicStrategyDirectory(query)
  } catch (error) {
    console.error("[strategy-directory] failed to load:", error)
    directory = null
  }
  const items = directory?.items ?? []
  const total = directory?.total ?? 0
  const apiParams = new URLSearchParams({ window: query.window })
  if (query.q) apiParams.set("q", query.q)
  if (query.family) apiParams.set("family", query.family)
  if (query.sort !== "recent") apiParams.set("sort", query.sort)

  return (
    <main className="min-h-screen bg-[#F7F6F3] text-[#111111]">
      <div className="mx-auto w-full max-w-6xl border-[#E4E2DD] px-6 py-12 md:border-x md:px-10 sm:py-16">
        <header className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-end">
          <div>
            <p className="font-mono text-[11px] tracking-[0.08em] text-[#6F6B64]">
              [ community strategy directory ]
            </p>
            <h1 className="mt-4 max-w-3xl text-4xl font-bold uppercase leading-[1.05] tracking-tight sm:text-5xl">
              Public strategies from builders.
            </h1>
            <p className="mt-5 max-w-[64ch] text-base leading-relaxed text-[#6F6B64] sm:text-lg">
              Public strategy definitions published by builders: metadata, thesis, parameters and
              server-computed paper performance. Private and unlisted strategies never appear here,
              and no wallet addresses are published. Forking copies a definition — it never
              deploys, trades or moves funds.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[11px] text-[#6F6B64]">
              <Link href="/leaderboard" className="underline underline-offset-4 hover:text-[#111111]">
                platform leaderboard
              </Link>
              <span>·</span>
              <Link href="/strategies" className="underline underline-offset-4 hover:text-[#111111]">
                open Strategy Lab
              </Link>
              <span>·</span>
              <Link href="/strategy/daily" className="underline underline-offset-4 hover:text-[#111111]">
                strategy lab daily
              </Link>
              <span>·</span>
              <a href="#methodology" className="underline underline-offset-4 hover:text-[#111111]">
                methodology
              </a>
            </div>
          </div>

          <div className="rounded-xl border border-[#E4E2DD] bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between border-b border-[#E4E2DD] pb-3">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                how listings work
              </span>
              <ShieldCheck className="h-4 w-4 text-[#6F6B64]" />
            </div>
            <ul className="mt-3 space-y-2 text-sm leading-relaxed text-[#6F6B64]">
              <li>
                <span className="text-[#111111]">Public</span> definitions are listed here and on
                their profile page.
              </li>
              <li>
                <span className="text-[#111111]">Unlisted</span> definitions are reachable by
                direct link only and excluded from the directory and search indexes.
              </li>
              <li>
                <span className="text-[#111111]">Private</span> definitions are visible only to
                their owner.
              </li>
              <li>Paper results are simulated fills; they are never ranked as live performance.</li>
            </ul>
          </div>
        </header>

        {directory === null ? (
          <section className="mt-10 rounded-xl border border-[#E4E2DD] bg-white p-6">
            <h2 className="text-lg font-semibold">Directory temporarily unavailable</h2>
            <p className="mt-2 max-w-[70ch] text-sm leading-relaxed text-[#6F6B64]">
              The database could not be reached, so no strategies are shown. Please try again
              shortly.
            </p>
          </section>
        ) : (
          <>
            <form
              action="/strategy"
              method="get"
              className="mt-8 rounded-xl border border-[#E4E2DD] bg-white p-4"
            >
              {query.window !== "30d" ? (
                <input type="hidden" name="window" value={query.window} />
              ) : null}
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-[220px] flex-1">
                  <label
                    htmlFor="directory-q"
                    className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]"
                  >
                    search
                  </label>
                  <input
                    id="directory-q"
                    name="q"
                    defaultValue={query.q}
                    placeholder="name, summary or thesis"
                    className="mt-1.5 w-full rounded-md border border-[#E4E2DD] bg-[#F7F6F3] px-3 py-2 text-sm text-[#111111] outline-none focus:border-neutral-900"
                  />
                </div>
                <div>
                  <label
                    htmlFor="directory-family"
                    className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]"
                  >
                    family
                  </label>
                  <select
                    id="directory-family"
                    name="family"
                    defaultValue={query.family ?? ""}
                    className="mt-1.5 rounded-md border border-[#E4E2DD] bg-[#F7F6F3] px-3 py-2 text-sm text-[#111111] outline-none focus:border-neutral-900"
                  >
                    <option value="">All families</option>
                    {DIRECTORY_FAMILIES.map((item) => (
                      <option key={item} value={item}>
                        {FAMILY_LABELS[item]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="directory-sort"
                    className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]"
                  >
                    sort
                  </label>
                  <select
                    id="directory-sort"
                    name="sort"
                    defaultValue={query.sort}
                    className="mt-1.5 rounded-md border border-[#E4E2DD] bg-[#F7F6F3] px-3 py-2 text-sm text-[#111111] outline-none focus:border-neutral-900"
                  >
                    {DIRECTORY_SORTS.map((item) => (
                      <option key={item} value={item}>
                        {SORT_LABELS[item]}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-neutral-50 transition hover:bg-neutral-800"
                >
                  Apply
                </button>
                {filtered || query.sort !== "recent" || query.window !== "30d" ? (
                  <Link
                    href="/strategy"
                    className="pb-2 text-xs text-[#6F6B64] underline underline-offset-4 hover:text-[#111111]"
                  >
                    Reset
                  </Link>
                ) : null}
              </div>
            </form>

            <section className="mt-5 flex flex-wrap items-center gap-2">
              <span className="mr-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                performance window
              </span>
              {PERFORMANCE_WINDOWS.map((item) => {
                const active = window === item
                return (
                  <Link
                    key={item}
                    href={directoryHref({
                      window: item,
                      q: query.q,
                      family: query.family,
                      sort: query.sort,
                    })}
                    aria-current={active ? "page" : undefined}
                    className={`rounded-md border px-3 py-1.5 font-mono text-[11px] transition ${
                      active
                        ? "border-neutral-900 bg-neutral-900 text-neutral-50"
                        : "border-[#E4E2DD] bg-white hover:bg-[#F7F6F3]"
                    }`}
                  >
                    {WINDOW_LABELS[item]}
                  </Link>
                )
              })}
              <span className="ml-auto font-mono text-[11px] text-[#6F6B64]">
                {filtered
                  ? `${items.length} of ${total} public strateg${total === 1 ? "y" : "ies"}`
                  : `${total} public strateg${total === 1 ? "y" : "ies"}`}
              </span>
            </section>

            {items.length === 0 ? (
              <section className="mt-6 rounded-xl border border-dashed border-[#E4E2DD] bg-white p-10 text-center">
                <FlaskConical className="mx-auto h-8 w-8 text-[#6F6B64]" />
                {filtered ? (
                  <>
                    <h2 className="mt-4 text-lg font-semibold">No public strategies match these filters</h2>
                    <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-[#6F6B64]">
                      Try a different search term or family, or clear the filters to see every
                      public builder strategy.
                    </p>
                    <Link
                      href="/strategy"
                      className="mt-4 inline-flex items-center gap-2 text-sm underline underline-offset-4"
                    >
                      Clear filters <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </>
                ) : (
                  <>
                    <h2 className="mt-4 text-lg font-semibold">No public builder strategies yet</h2>
                    <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-[#6F6B64]">
                      When a builder publishes a strategy definition as public, it appears here with
                      its thesis, parameters, fork count and paper performance (if deployed). You can
                      create one or fork a platform strategy in Strategy Lab.
                    </p>
                    <Link
                      href="/strategies"
                      className="mt-4 inline-flex items-center gap-2 text-sm underline underline-offset-4"
                    >
                      Open Strategy Lab <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </>
                )}
              </section>
            ) : (
              <section className="mt-6 grid gap-4 md:grid-cols-2">
                {items.map(({ definition, entry }) => {
                  const m = entry?.metrics ?? null
                  return (
                    <article
                      key={definition.id}
                      className="flex flex-col rounded-xl border border-[#E4E2DD] bg-white p-5"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/strategy/${definition.slug}`}
                          className="text-lg font-semibold tracking-tight underline-offset-4 hover:underline"
                        >
                          {definition.name}
                        </Link>
                        <span className="rounded border border-[#E4E2DD] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-[#6F6B64]">
                          {definition.family.replace(/_/g, " ")}
                        </span>
                        <span className="rounded border border-[#E4E2DD] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-[#6F6B64]">
                          v{definition.version}
                        </span>
                        {definition.source === "fork" ? (
                          <span className="rounded border border-[#E4E2DD] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-[#6F6B64]">
                            fork
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-[#6F6B64]">
                        by {definition.ownerLabel} · updated {definition.updatedAt.slice(0, 10)}
                      </p>
                      {definition.summary ? (
                        <p className="mt-3 text-sm leading-relaxed text-[#6F6B64]">
                          {definition.summary}
                        </p>
                      ) : null}

                      <div className="mt-4 rounded-lg border border-[#E4E2DD] bg-[#F7F6F3] p-4">
                        {entry && m ? (
                          <>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#6F6B64]">
                                latest deployment · {entry.mode} · {WINDOW_LABELS[window]}
                              </span>
                              <span className="font-mono text-[10px] text-[#6F6B64]">
                                {m.trades} trades · conf. {fmtNum(m.confidence, 2)}
                              </span>
                            </div>
                            <div className="mt-3 grid grid-cols-4 gap-3">
                              <div>
                                <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#6F6B64]">
                                  Net PnL
                                </p>
                                <p className={`mt-1 text-sm font-semibold tabular-nums ${tone(m.netPnl)}`}>
                                  {fmtUsd(m.netPnl)}
                                </p>
                              </div>
                              <div>
                                <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#6F6B64]">
                                  ROI
                                </p>
                                <p className={`mt-1 text-sm font-semibold tabular-nums ${tone(m.roiPct)}`}>
                                  {fmtPct(m.roiPct)}
                                </p>
                              </div>
                              <div>
                                <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#6F6B64]">
                                  Max DD
                                </p>
                                <p className="mt-1 text-sm font-semibold tabular-nums">
                                  {fmtPct(m.maxDrawdownPct)}
                                </p>
                              </div>
                              <div>
                                <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#6F6B64]">
                                  Sharpe
                                </p>
                                <p className="mt-1 text-sm font-semibold tabular-nums">
                                  {fmtNum(m.sharpe)}
                                </p>
                              </div>
                            </div>
                            {m.lowSample ? (
                              <p className="mt-2 font-mono text-[10px] text-[#B42318]">
                                low sample — fewer than 20 closed trades
                              </p>
                            ) : null}
                          </>
                        ) : (
                          <p className="text-sm text-[#6F6B64]">
                            No paper deployment yet — this definition is published and forkable, but
                            has no tracked performance record.
                          </p>
                        )}
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6F6B64]">
                        <span className="font-mono">
                          {definition.forks} fork{definition.forks === 1 ? "" : "s"} ·{" "}
                          {definition.revisionCount} revision
                          {definition.revisionCount === 1 ? "" : "s"}
                        </span>
                        <Link
                          href={`/strategy/${definition.slug}`}
                          className="inline-flex items-center gap-1 text-[#111111] underline underline-offset-4"
                        >
                          View profile <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </article>
                  )
                })}
              </section>
            )}

            <section
              id="methodology"
              className="mt-8 rounded-xl border border-[#E4E2DD] bg-white p-6"
            >
              <div className="flex items-center gap-2">
                <FlaskConical className="h-4 w-4 text-[#6F6B64]" />
                <h2 className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                  methodology &amp; risk disclosure
                </h2>
              </div>
              <p className="mt-3 max-w-[90ch] text-sm leading-relaxed text-[#111111]">
                {PERFORMANCE_METHODOLOGY}
              </p>
              <p className="mt-3 max-w-[90ch] text-sm leading-relaxed text-[#6F6B64]">
                {LEADERBOARD_DISCLAIMER}
              </p>
              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#6F6B64]">
                <Link href="/risk-disclosure" className="underline underline-offset-4 hover:text-[#111111]">
                  Risk disclosure
                </Link>
                <Link href="/leaderboard" className="underline underline-offset-4 hover:text-[#111111]">
                  Platform leaderboard
                </Link>
                <a
                  href={`/api/strategies/public?${apiParams.toString()}`}
                  className="underline underline-offset-4 hover:text-[#111111]"
                >
                  JSON API
                </a>
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  )
}
