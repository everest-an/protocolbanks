import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import {
  ArrowLeft,
  Download,
  FlaskConical,
  GitFork,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react"
import { OG_IMAGE } from "@/lib/seo"
import {
  getPublicStrategyProfile,
  type PublicStrategyProfile,
} from "@/lib/strategies/profile"
import { PERFORMANCE_WINDOWS, type PerformanceWindow } from "@/lib/strategies/performance"
import { STRATEGY_VISIBILITY_LABELS } from "@/lib/strategies/definition-rules"
import { ForkStrategyButton } from "@/components/fork-strategy-button"
import { EquityCurveChart, MonthlyPnlChart } from "@/components/performance-series-charts"

export const dynamic = "force-dynamic"

const BASE_URL = "https://www.protocolbanks.com"

type Params = Promise<{ slug: string }>
type SearchParams = Promise<Record<string, string | string[] | undefined>>

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

async function loadProfile(
  slug: string,
  window?: string,
): Promise<PublicStrategyProfile | null> {
  try {
    return await getPublicStrategyProfile(slug, { window })
  } catch (error) {
    console.error("[strategy-profile] failed to load:", error)
    return null
  }
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params
  const profile = await loadProfile(slug)
  // Call notFound() here (not only in the page) so Next resolves the 404 status
  // before streaming the response for private/archived/missing profiles.
  if (!profile) notFound()
  const def = profile.definition
  const description = (
    def.summary ||
    `Server-computed performance, methodology and parameters for ${def.name}. Paper and live labelled separately. Not investment advice.`
  ).slice(0, 155)
  const canonical = `${BASE_URL}/strategy/${def.slug}`
  const displayName = def.name.length > 34 ? `${def.name.slice(0, 33)}…` : def.name
  return {
    title: `${displayName} — Strategy Profile | ProtocolBANKS`,
    description,
    alternates: { canonical },
    robots:
      def.visibility === "unlisted" ? { index: false, follow: false } : { index: true, follow: true },
    openGraph: {
      images: [OG_IMAGE],
      title: `${displayName} — Strategy Profile | ProtocolBANKS`,
      description,
      url: canonical,
      type: "website",
    },
  }
}

const WINDOW_LABELS: Record<PerformanceWindow, string> = {
  "7d": "7D",
  "30d": "30D",
  "90d": "90D",
  "180d": "180D",
  all: "ALL",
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

function fmtDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return `${date.toISOString().slice(0, 10)}`
}

function formatParamValue(value: unknown): string {
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "—"
  if (typeof value === "string") return value
  if (typeof value === "boolean") return value ? "true" : "false"
  if (value === null || value === undefined) return "—"
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

function toneFor(value: number | null): string {
  if (value === null || !Number.isFinite(value) || value === 0) return "text-[#111111]"
  return value > 0 ? "text-[#2E7D32]" : "text-[#B42318]"
}

function equitySourceLabel(source: string): string {
  if (source === "snapshot") return "account equity snapshots"
  if (source === "realized_trades") return "realized-trade equity curve"
  return "no equity curve"
}

function fmtPrice(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—"
  return value.toLocaleString("en-US", { maximumFractionDigits: 6 })
}

function fmtSize(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—"
  return value.toLocaleString("en-US", { maximumFractionDigits: 6 })
}

function fmtTimestamp(iso: string): string {
  return `${iso.slice(0, 16).replace("T", " ")} UTC`
}

export default async function StrategyProfilePage({
  params,
  searchParams,
}: {
  params: Params
  searchParams: SearchParams
}) {
  const { slug } = await params
  const raw = await searchParams

  const profile = await loadProfile(slug, first(raw.window))
  if (!profile) notFound()

  const def = profile.definition
  const entry = profile.entry
  const m = entry?.metrics ?? null
  const paramsEntries = Object.entries(def.params)

  return (
    <main className="min-h-screen bg-[#F7F6F3] text-[#111111]">
      <div className="mx-auto w-full max-w-6xl border-[#E4E2DD] px-6 py-12 md:border-x md:px-10 sm:py-16">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[11px] text-[#6F6B64]">
          <Link href="/leaderboard" className="inline-flex items-center gap-1.5 underline underline-offset-4 hover:text-[#111111]">
            <ArrowLeft className="h-3.5 w-3.5" />
            strategy leaderboard
          </Link>
          <span>·</span>
          <span>profile /{def.slug}</span>
        </div>

        <header className="mt-8 grid gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-start">
          <div>
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.1em] text-[#6F6B64]">
              <span className="rounded border border-[#E4E2DD] bg-white px-2 py-1">
                {def.family.replace(/_/g, " ")}
              </span>
              <span className="rounded border border-[#E4E2DD] bg-white px-2 py-1">
                v{def.version}
              </span>
              <span className="rounded border border-[#E4E2DD] bg-white px-2 py-1">
                {STRATEGY_VISIBILITY_LABELS[def.visibility]}
              </span>
              {def.source === "fork" ? (
                <span className="inline-flex items-center gap-1 rounded border border-[#E4E2DD] bg-white px-2 py-1">
                  <GitFork className="h-3 w-3" />
                  fork
                </span>
              ) : null}
            </div>
            <h1 className="mt-4 break-words text-3xl font-bold uppercase leading-[1.05] tracking-tight sm:text-5xl">
              {def.name}
            </h1>
            <p className="mt-4 font-mono text-[11px] text-[#6F6B64]">
              owner {def.ownerLabel} · updated {fmtDate(def.updatedAt)} · {def.forks} fork
              {def.forks === 1 ? "" : "s"} · {def.revisionCount} revision
              {def.revisionCount === 1 ? "" : "s"}
            </p>
            {def.summary ? (
              <p className="mt-5 max-w-[66ch] text-base leading-relaxed text-[#6F6B64] sm:text-lg">
                {def.summary}
              </p>
            ) : null}
            {def.forkedFrom ? (
              <p className="mt-3 text-sm text-[#6F6B64]">
                Forked from{" "}
                <Link
                  href={`/strategy/${def.forkedFrom.slug}`}
                  className="text-[#111111] underline underline-offset-4"
                >
                  {def.forkedFrom.name}
                </Link>
              </p>
            ) : null}
            {def.visibility === "unlisted" ? (
              <p className="mt-3 text-xs text-[#6F6B64]">
                Unlisted: reachable by direct link only and excluded from search indexing.
              </p>
            ) : null}
          </div>

          <div className="rounded-xl border border-[#E4E2DD] bg-white p-5 shadow-sm">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
              actions
            </span>
            <div className="mt-4 flex flex-wrap items-start gap-3">
              <ForkStrategyButton definitionId={def.id} name={def.name} />
              {entry ? (
                <>
                  <a
                    href={`/api/strategies/public/${def.slug}/export?format=csv&window=${profile.window}`}
                    className="inline-flex items-center gap-2 rounded-md bg-neutral-900 px-4 py-2.5 text-sm font-medium text-neutral-50 transition hover:bg-neutral-800"
                  >
                    <Download className="h-4 w-4" />
                    CSV report
                  </a>
                  <a
                    href={`/api/strategies/public/${def.slug}/export?format=pdf&window=${profile.window}`}
                    className="inline-flex items-center gap-2 rounded-md border border-[#E4E2DD] bg-white px-4 py-2.5 text-sm font-medium transition hover:bg-[#F7F6F3]"
                  >
                    <Download className="h-4 w-4" />
                    PDF report
                  </a>
                </>
              ) : null}
            </div>
            <p className="mt-4 text-xs leading-relaxed text-[#6F6B64]">
              Forking copies the definition into your workspace as a private strategy. It does not
              deploy, trade or move funds. Reports carry the ProtocolBANKS mark, methodology and
              protocolbanks.com.
            </p>
            {!entry ? (
              <p className="mt-2 text-xs leading-relaxed text-[#6F6B64]">
                Performance reports appear once the owner starts a tracked paper deployment for
                this strategy.
              </p>
            ) : null}
            {entry?.proposalSource === "definition" ? (
              <p className="mt-2 text-xs leading-relaxed text-[#6F6B64]">
                Owner paper deployment — simulated fills, not ranked on the platform competition
                leaderboard.
              </p>
            ) : null}
          </div>
        </header>

        {def.thesis ? (
          <section className="mt-10 rounded-xl border border-[#E4E2DD] bg-white p-6">
            <h2 className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
              thesis / hypothesis
            </h2>
            <p className="mt-3 max-w-[86ch] text-sm leading-relaxed text-[#111111]">{def.thesis}</p>
          </section>
        ) : null}

        {entry && m ? (
          <section className="mt-10">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="font-mono text-[11px] tracking-[0.08em] text-[#6F6B64]">
                  [ performance · server-computed ]
                </p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
                  {WINDOW_LABELS[profile.window]} performance
                </h2>
              </div>
              <div className="flex flex-wrap gap-2">
                {PERFORMANCE_WINDOWS.map((item) => {
                  const active = profile.window === item
                  return (
                    <Link
                      key={item}
                      href={`/strategy/${def.slug}?window=${item}`}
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
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-[#6F6B64]">
              <span className="rounded border border-[#E4E2DD] bg-white px-2 py-1 font-mono uppercase tracking-[0.08em]">
                {entry.mode}
              </span>
              {entry.stage !== entry.mode ? (
                <span className="rounded border border-[#E4E2DD] bg-white px-2 py-1 font-mono uppercase tracking-[0.08em]">
                  {entry.stage}
                </span>
              ) : null}
              {entry.ranked ? (
                <span className="rounded border border-[#E4E2DD] bg-white px-2 py-1 font-mono uppercase tracking-[0.08em]">
                  leaderboard rank #{entry.rank}
                </span>
              ) : (
                <span className="rounded border border-[#B42318]/30 bg-white px-2 py-1 font-mono uppercase tracking-[0.08em] text-[#B42318]">
                  unranked{entry.unrankedReason ? ` · ${entry.unrankedReason}` : ""}
                </span>
              )}
              <span>
                {entry.proposalSource === "definition"
                  ? `${entry.candidateName ?? "Owner definition"} · budget $${entry.budgetUsd.toLocaleString("en-US")} · ${entry.openTrades} open`
                  : `${entry.provider} / ${entry.model} · budget $${entry.budgetUsd.toLocaleString("en-US")} · ${entry.openTrades} open`}
              </span>
            </div>

            {m.lowSample ? (
              <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-600/30 bg-amber-50 px-4 py-3 text-sm text-[#7A4B00]">
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  Only {m.trades} closed trade{m.trades === 1 ? "" : "s"} in this window — below
                  the 20-trade sample confidence threshold. Treat these figures as provisional.
                </p>
              </div>
            ) : null}

            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[#E4E2DD] bg-white p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                  net pnl
                </p>
                <p className={`mt-2 text-2xl font-semibold tabular-nums ${toneFor(m.netPnl)}`}>
                  {fmtUsd(m.netPnl)}
                </p>
                <p className="mt-1 text-xs text-[#6F6B64]">fees {fmtUsd(m.fees)} (already net)</p>
              </div>
              <div className="rounded-xl border border-[#E4E2DD] bg-white p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                  roi
                </p>
                <p className={`mt-2 text-2xl font-semibold tabular-nums ${toneFor(m.roiPct)}`}>
                  {fmtPct(m.roiPct)}
                </p>
                <p className="mt-1 text-xs text-[#6F6B64]">
                  {m.startingEquity !== null && m.endingEquity !== null
                    ? `${fmtUsd(m.startingEquity)} → ${fmtUsd(m.endingEquity)}`
                    : "no starting equity"}
                </p>
              </div>
              <div className="rounded-xl border border-[#E4E2DD] bg-white p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                  max drawdown
                </p>
                <p className="mt-2 text-2xl font-semibold tabular-nums">
                  {fmtPct(m.maxDrawdownPct)}
                </p>
                <p className="mt-1 text-xs text-[#6F6B64]">peak-to-trough on equity</p>
              </div>
              <div className="rounded-xl border border-[#E4E2DD] bg-white p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                  sharpe
                </p>
                <p className="mt-2 text-2xl font-semibold tabular-nums">{fmtNum(m.sharpe)}</p>
                <p className="mt-1 text-xs text-[#6F6B64]">daily returns × √365, rf = 0</p>
              </div>
            </div>

            <div className="mt-4 grid gap-x-8 gap-y-5 rounded-xl border border-[#E4E2DD] bg-white p-6 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#6F6B64]">
                  win rate
                </p>
                <p className="mt-1 text-sm font-medium tabular-nums">{m.winRate.toFixed(1)}%</p>
                <p className="mt-0.5 text-[11px] text-[#6F6B64]">
                  {m.wins}W / {m.losses}L / {m.breakeven}B
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#6F6B64]">
                  profit factor
                </p>
                <p className="mt-1 text-sm font-medium tabular-nums">{fmtNum(m.profitFactor)}</p>
                <p className="mt-0.5 text-[11px] text-[#6F6B64]">
                  gross profit {fmtUsd(m.grossProfit)} / loss {fmtUsd(m.grossLoss)}
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#6F6B64]">
                  calmar
                </p>
                <p className="mt-1 text-sm font-medium tabular-nums">{fmtNum(m.calmar)}</p>
                <p className="mt-0.5 text-[11px] text-[#6F6B64]">annualized ROI / max DD</p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#6F6B64]">
                  closed trades
                </p>
                <p className="mt-1 text-sm font-medium tabular-nums">{m.trades}</p>
                <p className="mt-0.5 text-[11px] text-[#6F6B64]">in this window</p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#6F6B64]">
                  sample confidence
                </p>
                <p className="mt-1 text-sm font-medium tabular-nums">{m.confidence.toFixed(2)}</p>
                <p className="mt-0.5 text-[11px] text-[#6F6B64]">trades / (trades + 50)</p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#6F6B64]">
                  monthly consistency
                </p>
                <p className="mt-1 text-sm font-medium tabular-nums">
                  {fmtPct(m.monthlyConsistency, 1)}
                </p>
                <p className="mt-0.5 text-[11px] text-[#6F6B64]">positive UTC months</p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#6F6B64]">
                  avg trade
                </p>
                <p className="mt-1 text-sm font-medium tabular-nums">
                  {fmtNum(m.avgHoldingHours, 1)}h
                </p>
                <p className="mt-0.5 text-[11px] text-[#6F6B64]">
                  avg win {m.avgWin !== null ? fmtUsd(m.avgWin) : "—"} · avg loss{" "}
                  {m.avgLoss !== null ? fmtUsd(m.avgLoss) : "—"}
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#6F6B64]">
                  risk-adjusted score
                </p>
                <p className="mt-1 text-sm font-medium tabular-nums">
                  {fmtNum(m.riskAdjustedScore, 3)}
                </p>
                <p className="mt-0.5 text-[11px] text-[#6F6B64]">ROI / max(1, max DD)</p>
              </div>
            </div>

            <p className="mt-3 text-xs text-[#6F6B64]">
              Equity source: {equitySourceLabel(m.equitySource)} · window{" "}
              {m.windowStart ? fmtDate(m.windowStart) : "inception"} → {fmtDate(m.windowEnd)}
            </p>

            {profile.series ? (
              <div className="mt-6 grid gap-4 lg:grid-cols-[1.3fr_0.7fr]">
                <EquityCurveChart series={profile.series} />
                <MonthlyPnlChart months={profile.series.monthlyPnl} />
              </div>
            ) : null}

            {profile.recentTrades.length > 0 ? (
              <div
                className="mt-4 rounded-xl border border-[#E4E2DD] bg-white p-5"
                data-testid="recent-fills"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                    recent fills
                  </h3>
                  <span className="font-mono text-[10px] text-[#6F6B64]">
                    latest {profile.recentTrades.length} · newest first ·{" "}
                    {entry.mode === "live" ? "live account fills" : "paper fills (simulated)"}
                  </span>
                </div>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[760px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E4E2DD] font-mono text-[10px] uppercase tracking-[0.08em] text-[#6F6B64]">
                        <th className="py-2 pr-3 font-normal">opened</th>
                        <th className="py-2 pr-3 font-normal">market / side</th>
                        <th className="py-2 pr-3 text-right font-normal">size</th>
                        <th className="py-2 pr-3 text-right font-normal">entry</th>
                        <th className="py-2 pr-3 text-right font-normal">exit</th>
                        <th className="py-2 pr-3 text-right font-normal">net pnl</th>
                        <th className="py-2 pr-3 text-right font-normal">fees</th>
                        <th className="py-2 pr-3 font-normal">status</th>
                        <th className="py-2 font-normal">reason</th>
                      </tr>
                    </thead>
                    <tbody>
                      {profile.recentTrades.map((trade, index) => (
                        <tr
                          key={`${trade.openedAt}-${trade.symbol}-${index}`}
                          className="border-b border-[#E4E2DD]/70 last:border-b-0"
                        >
                          <td className="whitespace-nowrap py-2 pr-3 font-mono text-[11px] text-[#6F6B64]">
                            {fmtTimestamp(trade.openedAt)}
                          </td>
                          <td className="whitespace-nowrap py-2 pr-3">
                            <span className="font-medium">{trade.symbol}</span>{" "}
                            <span
                              className={`font-mono text-[10px] uppercase ${
                                trade.side === "long"
                                  ? "text-[#2E7D32]"
                                  : trade.side === "short"
                                    ? "text-[#B42318]"
                                    : "text-[#6F6B64]"
                              }`}
                            >
                              {trade.side}
                            </span>
                          </td>
                          <td className="py-2 pr-3 text-right tabular-nums">{fmtSize(trade.size)}</td>
                          <td className="py-2 pr-3 text-right tabular-nums">
                            {fmtPrice(trade.entryPrice)}
                          </td>
                          <td className="py-2 pr-3 text-right tabular-nums">
                            {fmtPrice(trade.exitPrice)}
                          </td>
                          <td
                            className={`py-2 pr-3 text-right tabular-nums ${toneFor(trade.pnl)}`}
                          >
                            {trade.pnl === null ? "—" : fmtUsd(trade.pnl)}
                          </td>
                          <td className="py-2 pr-3 text-right tabular-nums text-[#6F6B64]">
                            {trade.fees === null ? "—" : fmtUsd(trade.fees)}
                          </td>
                          <td className="py-2 pr-3">
                            <span
                              className={`rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                                trade.status === "open"
                                  ? "border-amber-600/30 bg-amber-50 text-[#7A4B00]"
                                  : "border-[#E4E2DD] bg-[#F7F6F3] text-[#6F6B64]"
                              }`}
                            >
                              {trade.status}
                            </span>
                          </td>
                          <td
                            className="max-w-[220px] truncate py-2 text-[11px] text-[#6F6B64]"
                            title={trade.reason ?? undefined}
                          >
                            {trade.reason ?? "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-3 text-[11px] text-[#6F6B64]">
                  Latest fills recorded for the tracked deployment (all time, not limited to the
                  selected window). Open trades show no realized PnL yet.{" "}
                  {entry.mode === "live"
                    ? "Live fills reflect real account activity."
                    : "Paper fills are simulated by the strategy runtime and do not represent real orders."}
                </p>
              </div>
            ) : null}
          </section>
        ) : (
          <section className="mt-10 rounded-xl border border-[#E4E2DD] bg-white p-6">
            <p className="font-mono text-[11px] tracking-[0.08em] text-[#6F6B64]">
              [ performance ]
            </p>
            <h2 className="mt-2 text-xl font-semibold">No active performance record yet</h2>
            <p className="mt-2 max-w-[72ch] text-sm leading-relaxed text-[#6F6B64]">
              This strategy has no active paper or live deployment with tracked trades. Metrics and
              downloadable reports appear automatically once it is running. Forking copies the
              definition only — it does not execute trades.
            </p>
          </section>
        )}

        <section className="mt-10 grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="rounded-xl border border-[#E4E2DD] bg-white p-6">
            <div className="flex items-center gap-2">
              <GitFork className="h-4 w-4 text-[#6F6B64]" />
              <h2 className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                definition &amp; parameters
              </h2>
            </div>
            {paramsEntries.length ? (
              <dl className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-2">
                {paramsEntries.map(([key, value]) => (
                  <div
                    key={key}
                    className="flex items-baseline justify-between gap-4 border-b border-[#E4E2DD] py-1.5 text-sm last:border-b-0"
                  >
                    <dt className="font-mono text-xs text-[#6F6B64]">{key}</dt>
                    <dd className="text-right font-medium tabular-nums">{formatParamValue(value)}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="mt-3 text-sm text-[#6F6B64]">No parameters recorded.</p>
            )}
            <div className="mt-5 flex flex-wrap gap-2 text-xs text-[#6F6B64]">
              <span className="rounded border border-[#E4E2DD] px-2 py-1 font-mono">
                family {def.family}
              </span>
              <span className="rounded border border-[#E4E2DD] px-2 py-1 font-mono">
                source {def.source}
              </span>
              <span className="rounded border border-[#E4E2DD] px-2 py-1 font-mono">
                created {fmtDate(def.createdAt)}
              </span>
              <span className="rounded border border-[#E4E2DD] px-2 py-1 font-mono">
                version {def.version}
              </span>
            </div>
            {def.tags.length ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {def.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-[#E4E2DD] bg-[#F7F6F3] px-2.5 py-0.5 font-mono text-[10px] text-[#6F6B64]"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            ) : null}
          </div>

          <div className="rounded-xl border border-[#E4E2DD] bg-white p-6">
            <div className="flex items-center gap-2">
              <FlaskConical className="h-4 w-4 text-[#6F6B64]" />
              <h2 className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                methodology &amp; risk disclosure
              </h2>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[#111111]">{profile.methodology}</p>
            <p className="mt-3 text-sm leading-relaxed text-[#6F6B64]">{profile.disclaimer}</p>
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#6F6B64]">
              <Link href="/risk-disclosure" className="underline underline-offset-4 hover:text-[#111111]">
                Risk disclosure
              </Link>
              <Link href="/leaderboard" className="underline underline-offset-4 hover:text-[#111111]">
                Full leaderboard
              </Link>
              <Link href="/strategies" className="underline underline-offset-4 hover:text-[#111111]">
                Strategy Lab
              </Link>
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5" />
                Not investment advice
              </span>
            </div>
          </div>
        </section>
      </div>
    </main>
  )
}
