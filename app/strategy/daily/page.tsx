import type { Metadata } from "next"
import Link from "next/link"
import { ArrowUpRight, FlaskConical, ShieldCheck, Waves } from "lucide-react"
import { OG_IMAGE } from "@/lib/seo"
import {
  compactUsd,
  getStrategyLabDaily,
  signedCompactUsd,
  signedPct,
  type StrategyLabDaily,
  type StrategyLabDailyStrategyRow,
} from "@/lib/strategies/insights"
import { PERFORMANCE_WINDOWS, type PerformanceWindow } from "@/lib/strategies/performance"

export const dynamic = "force-dynamic"

const BASE_URL = "https://www.protocolbanks.com"

export const metadata: Metadata = {
  title: "Strategy Lab Daily — Whales & Paper League | ProtocolBANKS",
  description:
    "A daily server-computed read on tracked public Hyperliquid whale books and the paper strategy competition: concentration, drawdown, win rate, fees and sample confidence. Public data, paper only, not investment advice.",
  alternates: { canonical: `${BASE_URL}/strategy/daily` },
  openGraph: {
    images: [OG_IMAGE],
    title: "Strategy Lab Daily — Whales & Paper League | ProtocolBANKS",
    description:
      "Daily whale watch and paper strategy league: what stands out in tracked public Hyperliquid accounts and the platform's paper competition. Not copy trading, not advice.",
    url: `${BASE_URL}/strategy/daily`,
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

type SearchParams = Promise<Record<string, string | string[] | undefined>>

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

function tone(value: number | null): string {
  if (value === null || !Number.isFinite(value) || value === 0) return "text-[#111111]"
  return value > 0 ? "text-[#2E7D32]" : "text-[#B42318]"
}

function fmtTime(iso: string): string {
  return `${iso.slice(0, 16).replace("T", " ")} UTC`
}

function fmtNum(value: number | null, digits = 2): string {
  if (value === null || !Number.isFinite(value)) return "—"
  return value.toFixed(digits)
}

function StrategyRow({ row }: { row: StrategyLabDailyStrategyRow }) {
  return (
    <tr className={`border-b border-[#E4E2DD] align-top last:border-b-0 ${row.ranked ? "" : "bg-[#FBFAF8] text-[#6F6B64]"}`}>
      <td className="px-4 py-3 text-sm font-semibold tabular-nums">{row.rank ?? "—"}</td>
      <td className="px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          {row.profileUrl ? (
            <Link href={row.profileUrl} className="font-medium text-[#111111] underline-offset-4 hover:underline">
              {row.name}
            </Link>
          ) : (
            <span className="font-medium text-[#111111]">{row.name}</span>
          )}
          <span className="rounded border border-[#E4E2DD] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-[#6F6B64]">
            {row.mode}
          </span>
          {row.lowSample && row.trades > 0 ? (
            <span className="rounded border border-[#E4E2DD] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-[#6F6B64]">
              low sample
            </span>
          ) : null}
        </div>
        <p className="mt-0.5 text-xs text-[#6F6B64]">
          {row.family.replace(/_/g, " ")} · {row.proposalSource}
        </p>
        {row.unrankedReason ? (
          <p className="mt-0.5 text-xs text-[#B42318]">{row.unrankedReason}</p>
        ) : null}
      </td>
      <td className="px-4 py-3 text-right tabular-nums">{row.trades}</td>
      <td className={`px-4 py-3 text-right tabular-nums ${tone(row.netPnl)}`}>
        {signedCompactUsd(row.netPnl)}
      </td>
      <td className={`px-4 py-3 text-right tabular-nums ${tone(row.roiPct)}`}>
        {signedPct(row.roiPct)}
      </td>
      <td className="px-4 py-3 text-right tabular-nums">{fmtNum(row.maxDrawdownPct)}%</td>
      <td className="px-4 py-3 text-right tabular-nums">{fmtNum(row.sharpe)}</td>
      <td className="px-4 py-3 text-right tabular-nums">{row.winRate.toFixed(1)}%</td>
      <td className="px-4 py-3 text-right tabular-nums">{row.confidence.toFixed(2)}</td>
      <td className="px-4 py-3 text-right font-medium tabular-nums">{fmtNum(row.score, 3)}</td>
    </tr>
  )
}

async function loadDaily(window: PerformanceWindow): Promise<StrategyLabDaily | null> {
  try {
    return await getStrategyLabDaily({ window })
  } catch (error) {
    console.error("[strategy-daily] failed to load:", error)
    return null
  }
}

export default async function StrategyDailyPage({ searchParams }: { searchParams: SearchParams }) {
  const raw = await searchParams
  const windowParam = first(raw.window)
  const window: PerformanceWindow = (PERFORMANCE_WINDOWS as readonly string[]).includes(windowParam ?? "")
    ? (windowParam as PerformanceWindow)
    : "30d"
  const daily = await loadDaily(window)

  return (
    <main className="min-h-screen bg-[#F7F6F3] text-[#111111]">
      <div className="mx-auto w-full max-w-6xl border-[#E4E2DD] px-6 py-12 md:border-x md:px-10 sm:py-16">
        <header className="grid gap-8 lg:grid-cols-[1.12fr_0.88fr] lg:items-end">
          <div>
            <p className="font-mono text-[11px] tracking-[0.08em] text-[#6F6B64]">
              [ strategy lab daily ]
            </p>
            <h1 className="mt-4 max-w-3xl text-4xl font-bold uppercase leading-[1.05] tracking-tight sm:text-5xl">
              Whales, rules and paper traders. One daily read.
            </h1>
            <p className="mt-5 max-w-[64ch] text-base leading-relaxed text-[#6F6B64] sm:text-lg">
              A server-computed daily note on tracked public Hyperliquid whale books and the
              platform&apos;s paper strategy competition. We show the numbers that stand out — and
              the ones that should make you skeptical. Public data, paper only, never copy trading
              or investment advice.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[11px] text-[#6F6B64]">
              <Link href="/leaderboard" className="underline underline-offset-4 hover:text-[#111111]">
                platform leaderboard
              </Link>
              <span>·</span>
              <Link href="/strategy" className="underline underline-offset-4 hover:text-[#111111]">
                community directory
              </Link>
              <span>·</span>
              <Link href="/strategies" className="underline underline-offset-4 hover:text-[#111111]">
                open Strategy Lab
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
                today&apos;s take · {daily?.date ?? "unavailable"}
              </span>
              <ShieldCheck className="h-4 w-4 text-[#6F6B64]" />
            </div>
            {daily ? (
              <>
                <p className="mt-3 text-sm leading-relaxed text-[#111111]">{daily.viewpoint}</p>
                <p className="mt-3 font-mono text-[10px] text-[#6F6B64]">
                  generated {fmtTime(daily.generatedAt)}
                  {daily.whales.snapshotDate ? ` · whale snapshot ${daily.whales.snapshotDate}` : ""}
                </p>
              </>
            ) : (
              <p className="mt-3 text-sm leading-relaxed text-[#6F6B64]">
                The daily brief is temporarily unavailable. No figures are shown rather than stale
                or invented numbers.
              </p>
            )}
          </div>
        </header>

        {daily === null ? (
          <section className="mt-10 rounded-xl border border-[#E4E2DD] bg-white p-6">
            <h2 className="text-lg font-semibold">Strategy Lab Daily is temporarily unavailable</h2>
            <p className="mt-2 max-w-[70ch] text-sm leading-relaxed text-[#6F6B64]">
              The database could not be reached. Please try again shortly.
            </p>
          </section>
        ) : (
          <>
            <section className="mt-8 flex flex-wrap items-center gap-2">
              <span className="mr-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                paper window
              </span>
              {PERFORMANCE_WINDOWS.map((item) => {
                const active = window === item
                return (
                  <Link
                    key={item}
                    href={`/strategy/daily?window=${item}`}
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
            </section>

            <section className="mt-10">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="font-mono text-[11px] tracking-[0.08em] text-[#6F6B64]">
                    [ whale watch · public hyperliquid data ]
                  </p>
                  <h2 className="mt-2 max-w-3xl text-2xl font-semibold tracking-tight sm:text-3xl">
                    {daily.whales.headline}
                  </h2>
                </div>
                <div className="flex flex-wrap gap-4 font-mono text-[11px] text-[#6F6B64]">
                  <span>{daily.whales.tracked} tracked</span>
                  <span>·</span>
                  <span>{daily.whales.withdrawn} at $0</span>
                  <span>·</span>
                  <span>{compactUsd(daily.whales.totalEquity)} tracked equity</span>
                </div>
              </div>

              {daily.whales.rows.length === 0 ? (
                <div className="mt-5 rounded-xl border border-dashed border-[#E4E2DD] bg-white p-8 text-center">
                  <Waves className="mx-auto h-7 w-7 text-[#6F6B64]" />
                  <p className="mt-3 text-sm text-[#6F6B64]">
                    No tracked whale snapshots captured yet. The daily snapshot cron runs once per
                    day; this section fills in after the first run.
                  </p>
                </div>
              ) : (
                <>
                  <div className="mt-6 rounded-xl border border-[#E4E2DD] bg-white p-5 sm:p-6">
                    <div className="space-y-4">
                      {daily.whales.rows.map((row) => {
                        const maxEquity = Math.max(
                          ...daily.whales.rows.map((item) => Math.max(0, item.equity)),
                          1,
                        )
                        const widthPct =
                          row.equity > 0 ? Math.max(2, (row.equity / maxEquity) * 100) : 0
                        return (
                          <div key={`${row.label}-${row.shortAddress}`}>
                            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className={`text-sm font-medium ${row.status === "active" ? "text-[#111111]" : "text-[#6F6B64]"}`}>
                                  {row.label}
                                </span>
                                <span className="font-mono text-[10px] text-[#6F6B64]">
                                  {row.shortAddress}
                                </span>
                                {row.status === "withdrawn" ? (
                                  <span className="rounded border border-[#B42318]/30 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-[#B42318]">
                                    withdrawn
                                  </span>
                                ) : null}
                              </div>
                              <div className="flex flex-wrap items-baseline gap-x-4 font-mono text-[11px]">
                                <span className="font-semibold text-[#111111]">
                                  {compactUsd(row.equity)}
                                </span>
                                <span className={tone(row.monthPnl)}>
                                  30d PnL {signedCompactUsd(row.monthPnl)}
                                </span>
                                <span className="text-[#6F6B64]">{row.positions} pos</span>
                              </div>
                            </div>
                            <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#EFECE6]">
                              <div
                                className={`h-full rounded-full ${row.status === "active" ? "bg-[#111111]" : "bg-[#B42318]"}`}
                                style={{ width: `${widthPct}%` }}
                              />
                            </div>
                            <p className="mt-1.5 text-[11px] text-[#6F6B64]">
                              {row.style} · {row.confidence} confidence
                              {row.topCoin ? ` · top coin ${row.topCoin}` : ""}
                              {row.equityDelta !== null && Math.abs(row.equityDelta) >= 1
                                ? ` · equity ${row.equityDelta > 0 ? "+" : "-"}${compactUsd(Math.abs(row.equityDelta))} vs prior snapshot`
                                : ""}
                            </p>
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  <div className="mt-4 grid gap-3 md:grid-cols-3">
                    {daily.whales.insights.slice(0, 3).map((insight) => (
                      <div key={insight} className="rounded-xl border border-[#E4E2DD] bg-white p-4">
                        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                          observation
                        </p>
                        <p className="mt-2 text-sm leading-relaxed text-[#111111]">{insight}</p>
                      </div>
                    ))}
                  </div>
                  <p className="mt-3 text-xs text-[#6F6B64]">
                    Curated seed-tracked public Hyperliquid accounts only; addresses are truncated.
                    Styles are inferred from public fills, not intent. Not copy trading.
                  </p>
                </>
              )}
            </section>

            <section className="mt-12">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="font-mono text-[11px] tracking-[0.08em] text-[#6F6B64]">
                    [ paper league · {window} · closed trades only ]
                  </p>
                  <h2 className="mt-2 max-w-3xl text-2xl font-semibold tracking-tight sm:text-3xl">
                    {daily.strategy.headline}
                  </h2>
                </div>
                <div className="flex flex-wrap gap-4 font-mono text-[11px] text-[#6F6B64]">
                  <span>{daily.strategy.rankedSeats}/{daily.strategy.totalSeats} rankable</span>
                  <span>·</span>
                  <span>{daily.strategy.totalTrades} closed trades</span>
                  <span>·</span>
                  <span>{signedCompactUsd(daily.strategy.totalNetPnl)} net PnL</span>
                </div>
              </div>

              <div className="mt-6 overflow-x-auto rounded-xl border border-[#E4E2DD] bg-white">
                <table className="w-full min-w-[980px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E4E2DD] font-mono text-[10px] uppercase tracking-[0.1em] text-[#6F6B64]">
                      <th className="px-4 py-3 font-medium">#</th>
                      <th className="px-4 py-3 font-medium">Strategy</th>
                      <th className="px-4 py-3 text-right font-medium">Trades</th>
                      <th className="px-4 py-3 text-right font-medium">Net PnL</th>
                      <th className="px-4 py-3 text-right font-medium">ROI</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Max DD</th>
                      <th className="px-4 py-3 text-right font-medium">Sharpe</th>
                      <th className="px-4 py-3 text-right font-medium">Win %</th>
                      <th className="px-4 py-3 text-right font-medium">Conf.</th>
                      <th className="px-4 py-3 text-right font-medium">Score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {daily.strategy.rows.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="px-4 py-8 text-center text-sm text-[#6F6B64]">
                          No platform paper seats yet.
                        </td>
                      </tr>
                    ) : (
                      daily.strategy.rows.map((row) => <StrategyRow key={`${row.name}-${row.rank ?? "u"}`} row={row} />)
                    )}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {daily.strategy.insights.slice(0, 4).map((insight) => (
                  <div key={insight} className="rounded-xl border border-[#E4E2DD] bg-white p-4">
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                      observation
                    </p>
                    <p className="mt-2 text-sm leading-relaxed text-[#111111]">{insight}</p>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs text-[#6F6B64]">
                Paper seats only — simulated fills with real market data, net of fees and funding.
                Unranked seats are fallback baselines or have fewer than 5 closed trades in this
                window. See the{" "}
                <Link href="/leaderboard" className="underline underline-offset-4 hover:text-[#111111]">
                  full leaderboard
                </Link>{" "}
                for every window and CSV/PDF reports.
              </p>
            </section>

            <section id="methodology" className="mt-12 rounded-xl border border-[#E4E2DD] bg-white p-6">
              <div className="flex items-center gap-2">
                <FlaskConical className="h-4 w-4 text-[#6F6B64]" />
                <h2 className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                  methodology &amp; risk disclosure
                </h2>
              </div>
              <p className="mt-3 max-w-[90ch] text-sm leading-relaxed text-[#111111]">
                {daily.methodology}
              </p>
              <p className="mt-3 max-w-[90ch] text-sm leading-relaxed text-[#6F6B64]">
                {daily.disclaimer}
              </p>
              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#6F6B64]">
                <Link href="/risk-disclosure" className="underline underline-offset-4 hover:text-[#111111]">
                  Risk disclosure
                </Link>
                <Link href="/leaderboard" className="underline underline-offset-4 hover:text-[#111111]">
                  Platform leaderboard
                </Link>
                <Link href="/strategy" className="underline underline-offset-4 hover:text-[#111111]">
                  Community directory
                </Link>
                <a
                  href={`/api/strategies/insights/daily?window=${window}`}
                  className="underline underline-offset-4 hover:text-[#111111]"
                >
                  JSON API
                </a>
                <Link href="/strategies" className="inline-flex items-center gap-1 underline underline-offset-4 hover:text-[#111111]">
                  Open Strategy Lab <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  )
}
