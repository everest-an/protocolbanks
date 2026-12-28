import { prisma } from "@/lib/prisma"
import {
  getStrategyLeaderboard,
  LEADERBOARD_DISCLAIMER,
  type StrategyLeaderboard,
} from "./leaderboard"
import {
  isPerformanceWindow,
  PERFORMANCE_METHODOLOGY,
  type PerformanceWindow,
} from "./performance"

/**
 * Strategy Lab Daily: one deterministic, server-computed brief combining
 * tracked public Hyperliquid whale snapshots with the paper strategy
 * competition. Used by the public /strategy/daily page, the JSON API and the
 * daily chart/post generator.
 *
 * Guardrails:
 *  - Only curated seed-tracked public addresses are included; addresses are
 *    truncated in every public surface.
 *  - Whale styles are inferred from public fills, never presented as intent or
 *    copy-trading signals.
 *  - Paper results are labelled paper-only; no price predictions or advice.
 */

export const STRATEGY_DAILY_PATH = "/strategy/daily"

/** Required hashtags on every Strategy Lab Daily post (1–2 relevant tags). */
export const STRATEGY_DAILY_HASHTAGS = "#StrategyLab #AIAgents"

export const STRATEGY_DAILY_DISCLAIMER =
  "Public Hyperliquid address data and simulated paper results, for research and transparency only. Styles are inferred from public fills, not intent. This is not copy trading and not investment advice. Past performance does not guarantee future results; trading can lose the entire budget."

export interface DailyWhaleSnapshotInput {
  address: string
  label: string
  note: string | null
  snapshotAt: Date
  equity: number
  monthPnl: number | null
  monthVolume: number | null
  positions: number
  winRate: number | null
  style: string
  confidence: string
  metrics?: unknown
  previous?: {
    snapshotAt: Date
    equity: number
    monthPnl: number | null
  } | null
}

export interface StrategyLabDailyWhaleRow {
  label: string
  shortAddress: string
  note: string | null
  equity: number
  monthPnl: number | null
  monthVolume: number | null
  positions: number
  winRate: number | null
  style: string
  confidence: string
  topCoin: string | null
  status: "active" | "withdrawn"
  equityDelta: number | null
  monthPnlDelta: number | null
  snapshotAt: string
}

export interface StrategyLabDailyStrategyRow {
  rank: number | null
  ranked: boolean
  unrankedReason: string | null
  name: string
  definitionSlug: string | null
  profileUrl: string | null
  family: string
  stage: string
  mode: "paper" | "live"
  proposalSource: string
  trades: number
  openTrades: number
  netPnl: number
  fees: number
  roiPct: number | null
  maxDrawdownPct: number
  sharpe: number | null
  winRate: number
  profitFactor: number | null
  confidence: number
  lowSample: boolean
  score: number | null
}

export interface StrategyLabDaily {
  date: string
  generatedAt: string
  window: PerformanceWindow
  title: string
  headline: string
  viewpoint: string
  whales: {
    headline: string
    snapshotAt: string | null
    snapshotDate: string | null
    tracked: number
    withEquity: number
    withdrawn: number
    totalEquity: number
    totalMonthPnl: number
    top2SharePct: number | null
    rows: StrategyLabDailyWhaleRow[]
    insights: string[]
  }
  strategy: {
    headline: string
    window: PerformanceWindow
    totalSeats: number
    rankedSeats: number
    unrankedSeats: number
    totalTrades: number
    totalOpenTrades: number
    totalNetPnl: number
    totalFees: number
    top: StrategyLabDailyStrategyRow | null
    rows: StrategyLabDailyStrategyRow[]
    insights: string[]
  }
  social: {
    postText: string
    replyText: string
    altText: string
  }
  methodology: string
  disclaimer: string
}

export interface BuildStrategyLabDailyInput {
  generatedAt: Date
  window: PerformanceWindow
  leaderboard: StrategyLeaderboard
  whaleSnapshots: DailyWhaleSnapshotInput[]
}

export function shortTraderAddress(address: string): string {
  const clean = String(address ?? "").toLowerCase()
  if (clean.length < 12) return "0x…"
  return `${clean.slice(0, 6)}…${clean.slice(-4)}`
}

export function hongKongDateString(date: Date = new Date()): string {
  return new Date(date.getTime() + 8 * 3_600_000).toISOString().slice(0, 10)
}

export function compactUsd(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return "—"
  const abs = Math.abs(value)
  const sign = value < 0 ? "-" : ""
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(digits)}B`
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(digits)}M`
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(abs >= 1e5 ? 0 : digits)}K`
  if (abs >= 100) return `${sign}$${abs.toFixed(0)}`
  if (abs === 0) return "$0"
  return `${sign}$${abs.toFixed(2)}`
}

export function fmtUsd(value: number): string {
  if (!Number.isFinite(value)) return "—"
  const abs = Math.abs(value)
  const sign = value < 0 ? "-" : ""
  if (abs >= 1e3) return compactUsd(value, 1)
  return `${sign}$${abs.toFixed(2)}`
}

export function signedPct(value: number | null, digits = 2): string {
  if (value === null || !Number.isFinite(value)) return "—"
  const sign = value > 0 ? "+" : value < 0 ? "-" : ""
  return `${sign}${Math.abs(value).toFixed(digits)}%`
}

export function signedCompactUsd(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—"
  const sign = value > 0 ? "+" : value < 0 ? "-" : ""
  return `${sign}${compactUsd(Math.abs(value), 1)}`
}

function topCoinFromMetrics(metrics: unknown): string | null {
  if (!metrics || typeof metrics !== "object" || Array.isArray(metrics)) return null
  const raw = (metrics as Record<string, unknown>).topCoin
  if (typeof raw !== "string") return null
  const trimmed = raw.trim().slice(0, 20)
  return trimmed || null
}

function finiteOrNull(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

function toWhaleRow(input: DailyWhaleSnapshotInput): StrategyLabDailyWhaleRow {
  const equity = Number.isFinite(input.equity) ? input.equity : 0
  const monthPnl = finiteOrNull(input.monthPnl)
  const previous = input.previous ?? null
  const previousEquity = previous && Number.isFinite(previous.equity) ? previous.equity : null
  const previousPnl = previous ? finiteOrNull(previous.monthPnl) : null
  return {
    label: input.label,
    shortAddress: shortTraderAddress(input.address),
    note: input.note,
    equity,
    monthPnl,
    monthVolume: finiteOrNull(input.monthVolume),
    positions: Number.isFinite(input.positions) ? input.positions : 0,
    winRate: finiteOrNull(input.winRate),
    style: input.style,
    confidence: input.confidence,
    topCoin: topCoinFromMetrics(input.metrics),
    status: equity > 0 ? "active" : "withdrawn",
    equityDelta: previousEquity !== null ? equity - previousEquity : null,
    monthPnlDelta: previousPnl !== null && monthPnl !== null ? monthPnl - previousPnl : null,
    snapshotAt: input.snapshotAt.toISOString(),
  }
}

function buildWhaleInsights(
  rows: StrategyLabDailyWhaleRow[],
  summary: {
    tracked: number
    withdrawn: number
    totalEquity: number
    top2SharePct: number | null
  },
): string[] {
  const insights: string[] = []
  const active = rows.filter((row) => row.equity > 0)
  const withdrawn = rows.filter((row) => row.equity <= 0)

  if (summary.top2SharePct !== null && active.length >= 2 && summary.top2SharePct >= 50) {
    insights.push(
      `Top 2 tracked books hold ${summary.top2SharePct.toFixed(0)}% of the ${compactUsd(summary.totalEquity)} tracked equity` +
        (withdrawn.length
          ? `; ${withdrawn.length} of ${summary.tracked} tracked accounts sit at $0.`
          : "."),
    )
  } else if (rows.length) {
    insights.push(
      `${compactUsd(summary.totalEquity)} tracked across ${summary.tracked} public Hyperliquid book${summary.tracked === 1 ? "" : "s"}.`,
    )
  }

  const phantom = withdrawn
    .filter((row) => row.monthPnl !== null && Math.abs(row.monthPnl) >= 100_000)
    .sort((a, b) => Math.abs(b.monthPnl ?? 0) - Math.abs(a.monthPnl ?? 0))[0]
  if (phantom && phantom.monthPnl !== null) {
    insights.push(
      `${phantom.label} still prints ${compactUsd(phantom.monthPnl)} 30d PnL with $0 equity — headline PnL is not withdrawable capital.`,
    )
  }

  const busiest = [...active].sort((a, b) => b.positions - a.positions)[0]
  if (busiest && busiest.positions > 0) {
    const pnl = busiest.monthPnl ?? 0
    insights.push(
      pnl < 0
        ? `${busiest.label} holds ${busiest.positions} open positions on ${compactUsd(pnl)} 30d PnL — position count alone is not edge.`
        : `${busiest.label} runs ${busiest.positions} open positions with ${compactUsd(pnl)} 30d PnL (${busiest.style}, ${busiest.confidence} confidence).`,
    )
  }

  const leader = [...active].sort((a, b) => b.equity - a.equity)[0]
  if (leader) {
    const delta =
      leader.equityDelta !== null && Math.abs(leader.equityDelta) >= 1
        ? ` (${leader.equityDelta > 0 ? "+" : "-"}${compactUsd(Math.abs(leader.equityDelta))} vs prior snapshot)`
        : ""
    insights.push(
      `${leader.label} is the largest tracked book at ${compactUsd(leader.equity)} equity, ${compactUsd(leader.monthPnl ?? 0)} 30d PnL${delta}.`,
    )
  }
  return insights
}

function buildStrategyInsights(
  rows: StrategyLabDailyStrategyRow[],
  summary: {
    top: StrategyLabDailyStrategyRow | null
    rankedSeats: number
    totalSeats: number
    totalTrades: number
    totalFees: number
    totalNetPnl: number
  },
  window: PerformanceWindow,
): string[] {
  const insights: string[] = []
  const top = summary.top
  const ranked = rows.filter((row) => row.ranked)
  const zeroTrades = rows.filter((row) => row.trades === 0)
  const fallbacks = rows.filter((row) => row.proposalSource === "fallback")

  if (top) {
    if ((top.roiPct ?? 0) > 0) {
      insights.push(
        `Top rankable seat: ${top.name} at ${signedPct(top.roiPct)} net ROI over ${window} with ${top.trades} closed trades, ${top.maxDrawdownPct.toFixed(2)}% max drawdown and ${top.winRate.toFixed(1)}% win rate.`,
      )
    } else {
      insights.push(
        `No rankable seat is positive over ${window}: the leader ${top.name} is at ${signedPct(top.roiPct)} after fees.`,
      )
    }
  } else if (rows.length) {
    insights.push(
      `No seat is rankable over ${window} yet — all are waiting on closed trades or a non-fallback proposal.`,
    )
  } else {
    insights.push(`No seat is rankable over ${window} yet — no platform paper seats are tracked.`)
  }

  if (rows.length) {
    const parts: string[] = []
    if (zeroTrades.length) {
      parts.push(
        `${zeroTrades.length} ${zeroTrades.length === 1 ? "seat has" : "seats have"} 0 closed trades in ${window}`,
      )
    }
    if (fallbacks.length) {
      parts.push(
        `${fallbacks.length} fallback baseline${fallbacks.length === 1 ? " is" : "s are"} excluded`,
      )
    }
    const detail = parts.length ? ` (${parts.join("; ")})` : ""
    insights.push(
      `${summary.rankedSeats} of ${summary.totalSeats} paper seats are rankable right now${detail}.`,
    )
  }

  if (top && (top.roiPct ?? 0) > 0 && top.winRate >= 55) {
    insights.push(
      `${top.winRate.toFixed(1)}% win rate converts to only ${signedPct(top.roiPct)} net ROI after fees — hit rate is not edge.`,
    )
  } else if (ranked.length >= 2) {
    const rois = ranked.map((row) => row.roiPct ?? 0)
    const best = Math.max(...rois)
    const worst = Math.min(...rois)
    insights.push(
      `Ranked ${window} ROI spans ${signedPct(best)} to ${signedPct(worst)} across ${ranked.length} seats.`,
    )
  }

  if (summary.totalTrades > 0) {
    const confidences = rows
      .filter((row) => row.trades > 0)
      .map((row) => row.confidence)
      .filter((value) => Number.isFinite(value))
    const confPart = confidences.length
      ? ` Confidence reads ${Math.min(...confidences).toFixed(2)}–${Math.max(...confidences).toFixed(2)} (trades/(trades+50)).`
      : ""
    insights.push(
      `${summary.totalTrades} closed paper trades paid ${fmtUsd(summary.totalFees)} in fees for ${signedCompactUsd(summary.totalNetPnl)} net PnL across the board.${confPart}`,
    )
  }
  return insights
}

function buildSocialText(input: {
  date: string
  window: PerformanceWindow
  whales: StrategyLabDaily["whales"]
  strategy: StrategyLabDaily["strategy"]
}): { postText: string; replyText: string; altText: string } {
  const { date, window, whales, strategy } = input
  const top = strategy.top
  const whaleShort =
    whales.tracked === 0
      ? "no tracked whale snapshots yet"
      : whales.top2SharePct !== null && whales.top2SharePct >= 50
        ? `top 2 books hold ${whales.top2SharePct.toFixed(0)}% of ${compactUsd(whales.totalEquity)} tracked equity${
            whales.withdrawn
              ? `; ${whales.withdrawn} of ${whales.tracked} accounts sit at $0`
              : ""
          }`
        : `${compactUsd(whales.totalEquity)} tracked across ${whales.tracked} Hyperliquid books`
  const shortName = top && top.name.length > 26 ? `${top.name.slice(0, 25)}…` : (top?.name ?? "")
  const paperShort = top
    ? `${shortName} leads at ${signedPct(top.roiPct)} over ${window}; ${strategy.rankedSeats} of ${strategy.totalSeats} seats rankable`
    : `no rankable seats in ${window} yet`
  const line1 = `Strategy Lab Daily · ${date}`
  let postText = [
    line1,
    "",
    `Whale watch: ${whaleShort}.`,
    `Paper league: ${paperShort}.`,
    "",
    `Public data · paper only · not advice. ${STRATEGY_DAILY_HASHTAGS}`,
  ].join("\n")
  if (postText.length > 280) {
    postText = `${line1}\nWhales: ${compactUsd(whales.totalEquity)} tracked, ${whales.withdrawn} at $0. Paper: ${strategy.rankedSeats}/${strategy.totalSeats} seats rankable. Not advice. ${STRATEGY_DAILY_HASHTAGS}`
  }
  if (postText.length > 280) {
    const suffix = ` ${STRATEGY_DAILY_HASHTAGS}`
    postText = `${postText.slice(0, Math.max(0, 280 - suffix.length)).trimEnd()}${suffix}`
  }
  const replyPath = window === "30d" ? STRATEGY_DAILY_PATH : `${STRATEGY_DAILY_PATH}?window=${window}`
  return {
    postText,
    replyText: `Full brief with charts and methodology: https://www.protocolbanks.com${replyPath}`,
    altText: `ProtocolBANKS Strategy Lab Daily for ${date}: daily whale watch and paper league chart. Public Hyperliquid data and simulated paper results; not investment advice.`,
  }
}

export function buildStrategyLabDaily(input: BuildStrategyLabDailyInput): StrategyLabDaily {
  const { generatedAt, window, leaderboard, whaleSnapshots } = input
  const date = hongKongDateString(generatedAt)

  const whaleRows = whaleSnapshots
    .map(toWhaleRow)
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === "active" ? -1 : 1
      if (a.equity !== b.equity) return b.equity - a.equity
      return a.label.localeCompare(b.label)
    })
  const withEquity = whaleRows.filter((row) => row.equity > 0)
  const withdrawn = whaleRows.filter((row) => row.equity <= 0)
  const totalEquity = withEquity.reduce((sum, row) => sum + row.equity, 0)
  const totalMonthPnl = whaleRows.reduce((sum, row) => sum + (row.monthPnl ?? 0), 0)
  const top2Equity = withEquity.slice(0, 2).reduce((sum, row) => sum + row.equity, 0)
  const top2SharePct = totalEquity > 0 && withEquity.length >= 2 ? (top2Equity / totalEquity) * 100 : null
  const snapshotTimes = whaleRows
    .map((row) => new Date(row.snapshotAt).getTime())
    .filter((value) => Number.isFinite(value))
  const latestSnapshotMs = snapshotTimes.length ? Math.max(...snapshotTimes) : null
  const snapshotAt = latestSnapshotMs !== null ? new Date(latestSnapshotMs).toISOString() : null
  const snapshotDate = snapshotAt ? snapshotAt.slice(0, 10) : null

  const whaleSummary = {
    tracked: whaleRows.length,
    withEquity: withEquity.length,
    withdrawn: withdrawn.length,
    totalEquity,
    totalMonthPnl,
    top2SharePct,
    snapshotAt,
    snapshotDate,
  }
  const whaleInsights = buildWhaleInsights(whaleRows, whaleSummary)
  const whaleHeadline =
    whaleRows.length === 0
      ? "No tracked whale snapshots yet."
      : top2SharePct !== null && top2SharePct >= 50
        ? `Two books hold ${top2SharePct.toFixed(0)}% of ${compactUsd(totalEquity)} tracked equity.`
        : `${compactUsd(totalEquity)} tracked across ${whaleRows.length} Hyperliquid books.`

  const strategyRows: StrategyLabDailyStrategyRow[] = leaderboard.entries
    .map((entry) => ({
      rank: entry.rank,
      ranked: entry.ranked,
      unrankedReason: entry.unrankedReason,
      name: entry.name,
      definitionSlug: entry.definitionSlug,
      profileUrl: entry.definitionSlug ? `/strategy/${entry.definitionSlug}` : null,
      family: entry.family,
      stage: entry.stage,
      mode: entry.mode,
      proposalSource: entry.proposalSource,
      trades: entry.metrics.trades,
      openTrades: entry.openTrades,
      netPnl: entry.metrics.netPnl,
      fees: entry.metrics.fees,
      roiPct: entry.metrics.roiPct,
      maxDrawdownPct: entry.metrics.maxDrawdownPct,
      sharpe: entry.metrics.sharpe,
      winRate: entry.metrics.winRate,
      profitFactor: entry.metrics.profitFactor,
      confidence: entry.metrics.confidence,
      lowSample: entry.metrics.lowSample,
      score: entry.metrics.riskAdjustedScore,
    }))
    .sort((a, b) => {
      if (a.ranked !== b.ranked) return a.ranked ? -1 : 1
      if (a.ranked && b.ranked) return (a.rank ?? 999) - (b.rank ?? 999)
      return 0
    })
  const rankedRows = strategyRows.filter((row) => row.ranked)
  const top = rankedRows[0] ?? null
  const strategySummary = {
    window,
    totalSeats: strategyRows.length,
    rankedSeats: rankedRows.length,
    unrankedSeats: strategyRows.length - rankedRows.length,
    totalTrades: strategyRows.reduce((sum, row) => sum + row.trades, 0),
    totalOpenTrades: strategyRows.reduce((sum, row) => sum + row.openTrades, 0),
    totalNetPnl: strategyRows.reduce((sum, row) => sum + row.netPnl, 0),
    totalFees: strategyRows.reduce((sum, row) => sum + row.fees, 0),
    top,
    rows: strategyRows,
  }
  const strategyInsights = buildStrategyInsights(strategyRows, strategySummary, window)
  const strategyHeadline = top
    ? `${top.name} leads ${strategySummary.rankedSeats}/${strategySummary.totalSeats} rankable paper seats at ${signedPct(top.roiPct)} (${window}).`
    : `No rankable paper seats in ${window} yet.`

  const viewpointParts = [whaleInsights[0], strategyInsights[0]].filter(
    (value): value is string => Boolean(value),
  )
  const viewpoint = viewpointParts.length
    ? viewpointParts.join(" ")
    : "Not enough public whale or paper competition data yet for a daily read."
  const whalesSection: StrategyLabDaily["whales"] = {
    headline: whaleHeadline,
    ...whaleSummary,
    rows: whaleRows,
    insights: whaleInsights,
  }
  const strategySection: StrategyLabDaily["strategy"] = {
    headline: strategyHeadline,
    ...strategySummary,
    insights: strategyInsights,
  }
  const social = buildSocialText({
    date,
    window,
    whales: whalesSection,
    strategy: strategySection,
  })

  return {
    date,
    generatedAt: generatedAt.toISOString(),
    window,
    title: `Strategy Lab Daily · ${date}`,
    headline: `${whaleHeadline} ${strategyHeadline}`,
    viewpoint,
    whales: whalesSection,
    strategy: strategySection,
    social,
    methodology: PERFORMANCE_METHODOLOGY,
    disclaimer: `${STRATEGY_DAILY_DISCLAIMER} ${LEADERBOARD_DISCLAIMER}`,
  }
}

/**
 * Server-side data assembly: platform paper leaderboard + latest two snapshots
 * for each curated (seed) tracked Hyperliquid account.
 */
export async function getStrategyLabDaily(
  options: { window?: string | null; now?: Date } = {},
): Promise<StrategyLabDaily> {
  const now = options.now ?? new Date()
  const window: PerformanceWindow = isPerformanceWindow(options.window) ? options.window : "30d"
  const [board, tracked] = await Promise.all([
    getStrategyLeaderboard({ window, sort: "score", limit: 50, now }),
    prisma.trackedTrader.findMany({
      where: { active: true, source: "seed" },
      orderBy: { created_at: "asc" },
      select: { address: true, label: true, note: true },
    }),
  ])

  const addresses = [...new Set(tracked.map((trader) => trader.address.toLowerCase()))]
  const snapshots = addresses.length
    ? await prisma.traderSnapshot.findMany({
        where: { address: { in: addresses } },
        orderBy: { captured_at: "desc" },
        take: Math.max(40, addresses.length * 6),
        select: {
          address: true,
          captured_at: true,
          equity: true,
          month_pnl: true,
          month_volume: true,
          positions: true,
          win_rate: true,
          style: true,
          confidence: true,
          metrics: true,
        },
      })
    : []

  const byAddress = new Map<string, typeof snapshots>()
  for (const snapshot of snapshots) {
    const key = snapshot.address.toLowerCase()
    const list = byAddress.get(key) ?? []
    if (list.length < 2) list.push(snapshot)
    byAddress.set(key, list)
  }

  const whaleSnapshots: DailyWhaleSnapshotInput[] = []
  for (const trader of tracked) {
    const list = byAddress.get(trader.address.toLowerCase())
    if (!list || !list.length) continue
    const latest = list[0]
    const previous = list[1]
    whaleSnapshots.push({
      address: trader.address,
      label: trader.label ?? shortTraderAddress(trader.address),
      note: trader.note,
      snapshotAt: latest.captured_at,
      equity: latest.equity,
      monthPnl: latest.month_pnl,
      monthVolume: latest.month_volume,
      positions: latest.positions,
      winRate: latest.win_rate,
      style: latest.style,
      confidence: latest.confidence,
      metrics: latest.metrics,
      previous: previous
        ? {
            snapshotAt: previous.captured_at,
            equity: previous.equity,
            monthPnl: previous.month_pnl,
          }
        : null,
    })
  }

  return buildStrategyLabDaily({
    generatedAt: now,
    window,
    leaderboard: board,
    whaleSnapshots,
  })
}
