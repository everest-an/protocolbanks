import type { Metadata } from "next"
import Link from "next/link"
import { ArrowUpRight, Download, FlaskConical, ShieldCheck, Trophy } from "lucide-react"
import { OG_IMAGE } from "@/lib/seo"
import {
  getStrategyLeaderboard,
  parseLeaderboardQuery,
  PERFORMANCE_WINDOWS,
  type LeaderboardSort,
  type StrategyLeaderboard,
} from "@/lib/strategies/leaderboard"
import type { PerformanceMetrics, PerformanceWindow } from "@/lib/strategies/performance"
import { LEADERBOARD_SORTS } from "@/lib/strategies/leaderboard"

export const dynamic = "force-dynamic"

const BASE_URL = "https://www.protocolbanks.com"

export const metadata: Metadata = {
  title: "Strategy Leaderboard — ProtocolBANKS",
  description:
    "Server-computed performance for paper and live strategies: 7/30/90/180-day and all-time ROI, max drawdown, Sharpe, win rate, profit factor and sample confidence. No wallet addresses. CSV and PDF reports.",
  alternates: { canonical: `${BASE_URL}/leaderboard` },
  openGraph: {
    images: [OG_IMAGE],
    title: "Strategy Leaderboard — ProtocolBANKS",
    description:
      "One metrics engine for every strategy: drawdown, Sharpe, profit factor, sample confidence. Paper and live labelled separately. Download branded CSV and PDF reports.",
    url: `${BASE_URL}/leaderboard`,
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

const SORT_LABELS: Record<LeaderboardSort, string> = {
  score: "Risk-adjusted score",
  pnl: "Net PnL",
  roi: "ROI",
  drawdown: "Max drawdown (low first)",
  sharpe: "Sharpe",
  winRate: "Win rate",
  confidence: "Confidence",
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

function queryHref(window: PerformanceWindow, sort: LeaderboardSort): string {
  const params = new URLSearchParams({ window, sort })
  return `/leaderboard?${params.toString()}`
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

function median(values: number[]): number | null {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

function pnlTone(value: number | null): string {
  if (value === null || !Number.isFinite(value) || value === 0) return "text-[#111111]"
  return value > 0 ? "text-[#2E7D32]" : "text-[#B42318]"
}

function kpi(entries: StrategyLeaderboard["entries"]) {
  const ranked = entries.filter((entry) => entry.ranked)
  return {
    rankedCount: ranked.length,
    totalCount: entries.length,
    top: ranked[0] ?? null,
    totalPnl: entries.reduce((sum, entry) => sum + entry.metrics.netPnl, 0),
    medianMdd: median(entries.map((entry) => entry.metrics.maxDrawdownPct)),
  }
}

function metricsRow(m: PerformanceMetrics) {
  return {
    netPnl: fmtUsd(m.netPnl),
    roi: fmtPct(m.roiPct),
    mdd: fmtPct(m.maxDrawdownPct),
    sharpe: fmtNum(m.sharpe),
    winRate: `${m.winRate.toFixed(1)}%`,
    profitFactor: fmtNum(m.profitFactor),
    trades: String(m.trades),
    confidence: m.confidence.toFixed(2),
    score: fmtNum(m.riskAdjustedScore, 3),
  }
}

export default async function LeaderboardPage({ searchParams }: { searchParams: SearchParams }) {
  const raw = await searchParams
  const query = parseLeaderboardQuery({
    window: first(raw.window),
    sort: first(raw.sort),
    limit: first(raw.limit),
  })

  let report: StrategyLeaderboard | null = null
  try {
    report = await getStrategyLeaderboard(query)
  } catch (error) {
    console.error("[leaderboard] failed to load:", error)
    report = null
  }

  const entries = report?.entries ?? []
  const summary = kpi(entries)
  const exportBase = `/api/strategies/leaderboard/export`
  const exportQuery = `window=${query.window}&sort=${query.sort}&limit=100`

  return (
    <main className="min-h-screen bg-[#F7F6F3] text-[#111111]">
      <div className="mx-auto w-full max-w-6xl border-[#E4E2DD] px-6 py-12 md:border-x md:px-10 sm:py-16">
        <header className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-end">
          <div>
            <p className="font-mono text-[11px] tracking-[0.08em] text-[#6F6B64]">
              [ strategy leaderboard ]
            </p>
            <h1 className="mt-4 max-w-3xl text-4xl font-bold uppercase leading-[1.05] tracking-tight sm:text-5xl">
              One metrics engine. Every strategy.
            </h1>
            <p className="mt-5 max-w-[62ch] text-base leading-relaxed text-[#6F6B64] sm:text-lg">
              Server-computed performance over closed trades and each account&apos;s equity
              curve: trailing 7/30/90/180-day and all-time windows, drawdown, Sharpe, profit
              factor and sample confidence. Paper and live results are labelled separately,
              and no wallet addresses are published.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[11px] text-[#6F6B64]">
              <span>metrics computed server-side</span>
              <span>·</span>
              <span>no wallet addresses</span>
              <span>·</span>
              <Link href="/strategies" className="underline underline-offset-4 hover:text-[#111111]">
                open Strategy Lab
              </Link>
              <span>·</span>
              <Link href="/strategy" className="underline underline-offset-4 hover:text-[#111111]">
                community directory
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
                download branded report
              </span>
              <ShieldCheck className="h-4 w-4 text-[#6F6B64]" />
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[#6F6B64]">
              Every export carries the ProtocolBANKS wordmark and logo, the methodology and
              disclosure, and protocolbanks.com. CSV is the full table; PDF is a landscape A4
              report with KPI cards and page numbers.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <a
                href={`${exportBase}?format=csv&${exportQuery}`}
                className="inline-flex items-center gap-2 rounded-md bg-neutral-900 px-4 py-2.5 text-sm font-medium text-neutral-50 transition hover:bg-neutral-800"
              >
                <Download className="h-4 w-4" />
                Download CSV
              </a>
              <a
                href={`${exportBase}?format=pdf&${exportQuery}`}
                className="inline-flex items-center gap-2 rounded-md border border-[#E4E2DD] bg-white px-4 py-2.5 text-sm font-medium transition hover:bg-[#F7F6F3]"
              >
                <Download className="h-4 w-4" />
                Download PDF
              </a>
            </div>
            <p className="mt-3 font-mono text-[10px] text-[#6F6B64]">
              window {query.window} · sort {query.sort} · generated{" "}
              {report ? report.generatedAt.slice(0, 16).replace("T", " ") + " UTC" : "unavailable"}
            </p>
          </div>
        </header>

        {report === null ? (
          <section className="mt-10 rounded-xl border border-[#E4E2DD] bg-white p-6">
            <h2 className="text-lg font-semibold">Leaderboard temporarily unavailable</h2>
            <p className="mt-2 max-w-[70ch] text-sm leading-relaxed text-[#6F6B64]">
              The database could not be reached, so no figures are shown. We would rather show
              an honest empty state than stale or invented numbers. Please try again shortly.
            </p>
          </section>
        ) : (
          <>
            <section className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[#E4E2DD] bg-white p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                  ranked strategies
                </p>
                <p className="mt-3 text-3xl font-semibold tabular-nums">
                  {summary.rankedCount}
                  <span className="text-base font-normal text-[#6F6B64]"> / {summary.totalCount}</span>
                </p>
                <p className="mt-2 text-xs text-[#6F6B64]">
                  eligible: non-fallback, ≥ 5 closed trades in this window, scored
                </p>
              </div>
              <div className="rounded-xl border border-[#E4E2DD] bg-white p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                  top strategy · {WINDOW_LABELS[query.window]}
                </p>
                <p className="mt-3 break-words text-2xl font-semibold leading-tight">
                  {summary.top ? (
                    summary.top.definitionSlug ? (
                      <Link href={`/strategy/${summary.top.definitionSlug}`} className="hover:underline">
                        {summary.top.name}
                      </Link>
                    ) : (
                      summary.top.name
                    )
                  ) : (
                    "—"
                  )}
                </p>
                <p className="mt-2 text-xs text-[#6F6B64]">
                  {summary.top
                    ? `score ${fmtNum(summary.top.metrics.riskAdjustedScore, 3)} · ${summary.top.family}`
                    : "no ranked strategies yet"}
                </p>
              </div>
              <div className="rounded-xl border border-[#E4E2DD] bg-white p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                  total net pnl · listed
                </p>
                <p className={`mt-3 text-3xl font-semibold tabular-nums ${pnlTone(summary.totalPnl)}`}>
                  {fmtUsd(summary.totalPnl)}
                </p>
                <p className="mt-2 text-xs text-[#6F6B64]">
                  closed TradeRecord.pnl, already net of fees and funding
                </p>
              </div>
              <div className="rounded-xl border border-[#E4E2DD] bg-white p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                  median max drawdown
                </p>
                <p className="mt-3 text-3xl font-semibold tabular-nums">
                  {fmtPct(summary.medianMdd)}
                </p>
                <p className="mt-2 text-xs text-[#6F6B64]">peak-to-trough on the equity curve</p>
              </div>
            </section>

            <section className="mt-8 flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="mr-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                  window
                </span>
                {PERFORMANCE_WINDOWS.map((item) => {
                  const active = query.window === item
                  return (
                    <Link
                      key={item}
                      href={queryHref(item, query.sort)}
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
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="mr-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                  sort
                </span>
                {LEADERBOARD_SORTS.map((item) => {
                  const active = query.sort === item
                  return (
                    <Link
                      key={item}
                      href={queryHref(query.window, item)}
                      aria-current={active ? "page" : undefined}
                      className={`rounded-md border px-3 py-1.5 text-xs transition ${
                        active
                          ? "border-neutral-900 bg-neutral-900 text-neutral-50"
                          : "border-[#E4E2DD] bg-white text-[#6F6B64] hover:bg-[#F7F6F3] hover:text-[#111111]"
                      }`}
                    >
                      {SORT_LABELS[item]}
                    </Link>
                  )
                })}
              </div>
            </section>

            {entries.length === 0 ? (
              <section className="mt-6 rounded-xl border border-dashed border-[#E4E2DD] bg-white p-10 text-center">
                <Trophy className="mx-auto h-8 w-8 text-[#6F6B64]" />
                <h2 className="mt-4 text-lg font-semibold">No platform strategies tracked yet</h2>
                <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#6F6B64]">
                  Strategies appear here once the paper competition has active seats and closed
                  trades. Open Strategy Lab to see the discovery and tournament pipeline.
                </p>
                <Link
                  href="/strategies"
                  className="mt-4 inline-flex items-center gap-2 text-sm underline underline-offset-4"
                >
                  Open Strategy Lab <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </section>
            ) : (
              <section className="mt-6 overflow-x-auto rounded-xl border border-[#E4E2DD] bg-white">
                <table className="w-full min-w-[1080px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E4E2DD] font-mono text-[10px] uppercase tracking-[0.1em] text-[#6F6B64]">
                      <th className="px-4 py-3 font-medium">#</th>
                      <th className="px-4 py-3 font-medium">Strategy</th>
                      <th className="px-4 py-3 font-medium">Stage</th>
                      <th className="px-4 py-3 text-right font-medium">Net PnL</th>
                      <th className="px-4 py-3 text-right font-medium">ROI</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Max DD</th>
                      <th className="px-4 py-3 text-right font-medium">Sharpe</th>
                      <th className="px-4 py-3 text-right font-medium">Win %</th>
                      <th className="px-4 py-3 text-right font-medium">PF</th>
                      <th className="px-4 py-3 text-right font-medium">Trades</th>
                      <th className="px-4 py-3 text-right font-medium">Conf.</th>
                      <th className="px-4 py-3 text-right font-medium">Score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entries.map((entry) => {
                      const m = entry.metrics
                      const row = metricsRow(m)
                      const profileHref = entry.definitionSlug
                        ? `/strategy/${entry.definitionSlug}`
                        : null
                      return (
                        <tr
                          key={entry.id}
                          className={`border-b border-[#E4E2DD] align-top last:border-b-0 ${
                            entry.ranked ? "" : "bg-[#FBFAF8] text-[#6F6B64]"
                          }`}
                        >
                          <td className="px-4 py-4 text-sm font-semibold tabular-nums">
                            {entry.rank ?? "—"}
                          </td>
                          <td className="px-4 py-4">
                            <div className="flex flex-wrap items-center gap-2">
                              {profileHref ? (
                                <Link
                                  href={profileHref}
                                  className="font-medium text-[#111111] underline-offset-4 hover:underline"
                                >
                                  {entry.name}
                                </Link>
                              ) : (
                                <span className="font-medium text-[#111111]">{entry.name}</span>
                              )}
                              <span className="rounded border border-[#E4E2DD] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-[#6F6B64]">
                                {entry.mode}
                              </span>
                              {m.lowSample ? (
                                <span className="rounded border border-[#E4E2DD] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-[#6F6B64]">
                                  low sample
                                </span>
                              ) : null}
                            </div>
                            <p className="mt-1 text-xs text-[#6F6B64]">
                              {entry.provider} / {entry.model}
                            </p>
                            {entry.rationale ? (
                              <p className="mt-1 max-w-[30ch] text-xs leading-relaxed text-[#6F6B64]">
                                {entry.rationale}
                              </p>
                            ) : null}
                            {entry.unrankedReason ? (
                              <p className="mt-1 text-xs text-[#B42318]">{entry.unrankedReason}</p>
                            ) : null}
                            {profileHref ? (
                              <Link
                                href={profileHref}
                                className="mt-2 inline-flex items-center gap-1 font-mono text-[10px] text-[#6F6B64] underline underline-offset-4 hover:text-[#111111]"
                              >
                                view profile <ArrowUpRight className="h-3 w-3" />
                              </Link>
                            ) : null}
                          </td>
                          <td className="px-4 py-4">
                            <p className="text-xs font-medium">{entry.stage}</p>
                            <p className="mt-0.5 text-xs text-[#6F6B64]">{entry.family}</p>
                          </td>
                          <td className={`px-4 py-4 text-right tabular-nums ${pnlTone(m.netPnl)}`}>
                            {row.netPnl}
                          </td>
                          <td className={`px-4 py-4 text-right tabular-nums ${pnlTone(m.roiPct)}`}>
                            {row.roi}
                          </td>
                          <td className="px-4 py-4 text-right tabular-nums">{row.mdd}</td>
                          <td className="px-4 py-4 text-right tabular-nums">{row.sharpe}</td>
                          <td className="px-4 py-4 text-right tabular-nums">{row.winRate}</td>
                          <td className="px-4 py-4 text-right tabular-nums">{row.profitFactor}</td>
                          <td className="px-4 py-4 text-right tabular-nums">
                            {row.trades}
                            {entry.openTrades > 0 ? (
                              <span className="block text-[10px] text-[#6F6B64]">
                                +{entry.openTrades} open
                              </span>
                            ) : null}
                          </td>
                          <td className="px-4 py-4 text-right tabular-nums">{row.confidence}</td>
                          <td className="px-4 py-4 text-right font-medium tabular-nums">
                            {row.score}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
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
                {report.methodology}
              </p>
              <p className="mt-3 max-w-[90ch] text-sm leading-relaxed text-[#6F6B64]">
                {report.disclaimer}
              </p>
              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#6F6B64]">
                <Link href="/risk-disclosure" className="underline underline-offset-4 hover:text-[#111111]">
                  Risk disclosure
                </Link>
                <Link href="/live-track-record" className="underline underline-offset-4 hover:text-[#111111]">
                  Live track record
                </Link>
                <a
                  href="/api/strategies/leaderboard?window=30d"
                  className="underline underline-offset-4 hover:text-[#111111]"
                >
                  JSON API
                </a>
                <a
                  href={`${exportBase}?format=pdf&${exportQuery}`}
                  className="underline underline-offset-4 hover:text-[#111111]"
                >
                  PDF report
                </a>
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  )
}
