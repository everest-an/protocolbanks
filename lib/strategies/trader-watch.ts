import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import type { StrategyFamily, StrategyParams } from "./backtest"

/**
 * Trader Watch — public Hyperliquid address research.
 *
 * This is NOT copy trading. `userFills` shows outcomes, not intent: the same
 * fills can come from many indicators, parameters, order-book reads or hedges
 * on another venue. We infer a style and generate hypotheses, then test them
 * through the normal tournament/validation pipeline.
 */

export interface TraderSeed {
  address: string
  label: string
  note?: string
}

export const TRACKED_TRADERS: TraderSeed[] = [
  {
    address: "0x7fdafde5cfb5465924316eced2d3715494c517d1",
    label: "BobbyBigSize",
    note: "large multi-asset book",
  },
  {
    address: "0xf517639a8872e756ac98d3c65507d2ebc25cc032",
    label: "Vault leader (100x degen)",
    note: "vault leader; very high volume",
  },
  {
    address: "0x94dac1facdc4afd2614c3119447187b4143bc449",
    label: "Big Brother Capital",
    note: "vault leader; recent drawdown",
  },
  {
    address: "0xf5d81a135f756ca16544e53c20fc20643ec3ad53",
    label: "High-volume account",
    note: "likely market maker; volume ≫ equity",
  },
  {
    address: "0x024294c53a69c1e6b39810b3fac87385752fffa1",
    label: "High-ROI small account",
    note: "small equity, outsized PnL; verify history",
  },
  {
    address: "0x5b5d51203a0f9079f8aeb098a6523a13f298c060",
    label: "Former top PnL — now empty",
    note: "account value 0; do not follow blindly",
  },
  {
    address: "0xb83de012dba672c76a7dbbbf3e459cb59d7d6e36",
    label: "Former top PnL — now empty",
    note: "account value 0; do not follow blindly",
  },
]

export type TraderStyle =
  | "inactive / withdrawn"
  | "high-frequency / market-making-like"
  | "high-frequency directional/scalp"
  | "high-turnover multi-position book"
  | "multi-position portfolio"
  | "directional position trader"
  | "short-horizon reversal"
  | "mixed / insufficient data"

export interface TraderProfile {
  address: string
  label: string
  note?: string
  accountValue: number
  monthPnl: number | null
  monthVolume: number | null
  positions: number
  fillsSampled: number
  sampledDays: number
  fillsPerDay: number
  uniqueCoins: number
  openLongs: number
  openShorts: number
  winRate: number | null
  closedPnl: number | null
  avgFillIntervalMinutes: number | null
  avgHoldMinutes: number | null
  twoSidedRatio: number
  pnlConcentration: number | null
  topCoin: string | null
  largestPositionUsd: number | null
  style: TraderStyle
  confidence: "low" | "medium" | "high"
  observations: string[]
  hypothesis: string
  suggestedFamily: StrategyFamily | null
  suggestedLookback: number | null
  hypothesisSupported: boolean
  hypothesisReason: string
  hypothesisParams: StrategyParams | null
  history?: Array<{ capturedAt: string; equity: number; monthPnl: number | null }>
}

interface Fill {
  coin: string
  px: string
  sz: string
  side: "B" | "A"
  time: number
  startPosition: string
  dir: string
  closedPnl: string
  fee: string
}

interface PortfolioWindow {
  accountValueHistory?: Array<[number, string]>
  pnlHistory?: Array<[number, string]>
  vlm?: string
}

const ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/
const HL_INFO = "https://api.hyperliquid.xyz/info"
const CACHE_TTL_MS = 5 * 60_000
const cache = new Map<string, { at: number; profile: TraderProfile }>()

async function info<T>(body: Record<string, unknown>): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 20_000)
  try {
    const response = await fetch(HL_INFO, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
      cache: "no-store",
    })
    if (!response.ok) throw new Error(`Hyperliquid ${response.status}`)
    return (await response.json()) as T
  } finally {
    clearTimeout(timer)
  }
}

function round(value: number, digits = 2): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function lastPnl(portfolio: unknown): { pnl: number | null; volume: number | null } {
  if (!Array.isArray(portfolio)) return { pnl: null, volume: null }
  const month = portfolio.find(
    (entry): entry is [string, PortfolioWindow] =>
      Array.isArray(entry) && entry[0] === "month",
  )?.[1]
  const history = month?.pnlHistory ?? []
  return {
    pnl: history.length ? Number(history[history.length - 1][1]) : null,
    volume: month?.vlm != null ? Number(month.vlm) : null,
  }
}

function classify(
  accountValue: number,
  fillsPerDay: number,
  uniqueCoins: number,
  positions: number,
  winRate: number | null,
  avgInterval: number | null,
  avgHold: number | null,
  twoSidedRatio: number,
  fillsSampled: number,
): { style: TraderStyle; confidence: TraderProfile["confidence"] } {
  if (accountValue <= 0) return { style: "inactive / withdrawn", confidence: "high" }

  const capped = fillsSampled >= 1_900
  const baseConfidence: TraderProfile["confidence"] = capped ? "low" : "medium"

  if (positions >= 10) {
    return fillsPerDay > 50 && twoSidedRatio > 0.35
      ? { style: "high-turnover multi-position book", confidence: baseConfidence }
      : { style: "multi-position portfolio", confidence: baseConfidence }
  }
  if (fillsPerDay > 100) {
    return twoSidedRatio > 0.5 && avgHold !== null && avgHold < 180
      ? { style: "high-frequency / market-making-like", confidence: "low" }
      : { style: "high-frequency directional/scalp", confidence: "low" }
  }
  if (uniqueCoins <= 3 && positions <= 3) {
    return { style: "directional position trader", confidence: baseConfidence }
  }
  if (winRate !== null && winRate > 55 && avgHold !== null && avgHold < 120) {
    return { style: "short-horizon reversal", confidence: "low" }
  }
  return { style: "mixed / insufficient data", confidence: "low" }
}

export function normalizeTraderAddress(value: string): string | null {
  const address = value.trim()
  return ADDRESS_RE.test(address) ? address : null
}

function nearest(value: number, grid: number[]): number {
  return grid.reduce((best, item) =>
    Math.abs(item - value) < Math.abs(best - value) ? item : best,
  )
}

export function buildTraderHypothesis(profile: {
  style: TraderStyle
  avgHoldMinutes: number | null
  positions: number
}): {
  supported: boolean
  family: StrategyFamily | null
  lookback: number | null
  params: StrategyParams | null
  reason: string
} {
  const holdHours = profile.avgHoldMinutes ? profile.avgHoldMinutes / 60 : null
  const common = { takeProfitPct: 0.03, stopLossPct: 0.02 }

  if (profile.style === "inactive / withdrawn" || profile.style === "mixed / insufficient data") {
    return {
      supported: false,
      family: null,
      lookback: null,
      params: null,
      reason: "Insufficient activity or evidence to map to a single-asset DSL.",
    }
  }

  if (profile.style.includes("multi-position")) {
    const lookback = nearest(holdHours ?? 48, [24, 48, 96])
    return {
      supported: true,
      family: "cross_sectional_momentum",
      lookback,
      params: {
        lookback,
        rebalanceBars: 12,
        topN: 1,
        entry: 0,
        exit: 0,
        ...common,
      },
      reason:
        "Multi-position book maps to a cross-sectional momentum hypothesis; validation-only until the runtime supports portfolio allocation.",
    }
  }

  if (profile.style === "high-frequency / market-making-like") {
    const lookback = nearest(holdHours ?? 24, [12, 24, 48])
    return {
      supported: true,
      family: "mean_reversion",
      lookback,
      params: { lookback, entry: 1.5, exit: 0.3, ...common },
      reason: "Fast two-sided fills map to a short-horizon mean-reversion hypothesis.",
    }
  }

  if (profile.style === "short-horizon reversal") {
    const lookback = nearest(holdHours ?? 24, [12, 24, 48])
    return {
      supported: true,
      family: "mean_reversion",
      lookback,
      params: { lookback, entry: 1.5, exit: 0.3, ...common },
      reason: "High win rate with quick closes maps to a mean-reversion hypothesis.",
    }
  }

  if (profile.style === "high-frequency directional/scalp") {
    const lookback = nearest(holdHours ?? 24, [12, 24, 48])
    return {
      supported: true,
      family: "momentum",
      lookback,
      params: { lookback, entry: 0.5, exit: 0.2, fundingWeight: 0, ...common },
      reason: "Fast one-sided fills map to a short-horizon momentum hypothesis.",
    }
  }

  if (profile.style === "directional position trader") {
    const lookback = nearest(holdHours ?? 48, [24, 48, 96])
    return {
      supported: true,
      family: "breakout",
      lookback,
      params: { lookback, entry: 0, exit: 0, ...common },
      reason: "Concentrated directional positions map to a breakout/position hypothesis.",
    }
  }

  return {
    supported: false,
    family: null,
    lookback: null,
    params: null,
    reason: "No supported single-asset mapping for this style.",
  }
}

export async function profileTrader(address: string): Promise<TraderProfile> {
  const normalized = normalizeTraderAddress(address)
  if (!normalized) throw new Error("Enter a valid 0x address")

  const hit = cache.get(normalized.toLowerCase())
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.profile

  const [state, portfolio, fills] = await Promise.all([
    info<{
      marginSummary?: { accountValue?: string }
      assetPositions?: Array<{
        position: { coin: string; szi: string; entryPx?: string; positionValue?: string }
      }>
    }>({ type: "clearinghouseState", user: normalized }),
    info<unknown>({ type: "portfolio", user: normalized }),
    info<Fill[]>({ type: "userFills", user: normalized }),
  ])

  const seed = TRACKED_TRADERS.find(
    (item) => item.address.toLowerCase() === normalized.toLowerCase(),
  )
  const accountValue = Number(state.marginSummary?.accountValue ?? 0)
  const { pnl: monthPnl, volume: monthVolume } = lastPnl(portfolio)

  const openPositions = (state.assetPositions ?? []).filter(
    (item) => Number(item.position.szi) !== 0,
  )
  const largestPositionUsd = openPositions.length
    ? Math.max(
        ...openPositions.map((item) =>
          Math.abs(Number(item.position.positionValue ?? 0)),
        ),
      )
    : null

  const list = Array.isArray(fills) ? fills : []
  const times = list.map((fill) => Number(fill.time)).filter((time) => time > 0)
  const first = times.length ? Math.min(...times) : 0
  const last = times.length ? Math.max(...times) : 0
  const sampledDays = first > 0 ? Math.max((last - first) / 86_400_000, 1 / 24) : 0
  const fillsPerDay = sampledDays > 0 ? list.length / sampledDays : 0
  const avgFillIntervalMinutes =
    list.length > 1 && sampledDays > 0 ? (sampledDays * 1_440) / list.length : null

  const coins = new Set(list.map((fill) => fill.coin))
  const openLongs = list.filter((fill) => fill.dir.startsWith("Open Long")).length
  const openShorts = list.filter((fill) => fill.dir.startsWith("Open Short")).length
  const closes = list.filter((fill) => fill.dir.startsWith("Close"))
  const wins = closes.filter((fill) => Number(fill.closedPnl) > 0).length
  const winRate = closes.length ? round((wins / closes.length) * 100, 1) : null
  const closedPnl = closes.length
    ? round(closes.reduce((sum, fill) => sum + Number(fill.closedPnl || 0), 0))
    : null

  const twoSidedRatio =
    Math.max(openLongs, openShorts) > 0
      ? round(Math.min(openLongs, openShorts) / Math.max(openLongs, openShorts), 2)
      : 0

  // Pair recent opens/closes per coin to approximate holding time. This is a
  // sample, not a full position ledger.
  const sorted = [...list].sort((a, b) => a.time - b.time)
  const openTimes = new Map<string, number[]>()
  const holds: number[] = []
  for (const fill of sorted) {
    const long = fill.dir.startsWith("Open Long") || fill.dir.startsWith("Close Long")
    const key = `${fill.coin}:${long ? "long" : "short"}`
    if (fill.dir.startsWith("Open")) {
      const queue = openTimes.get(key) ?? []
      queue.push(fill.time)
      openTimes.set(key, queue)
    } else if (fill.dir.startsWith("Close")) {
      const queue = openTimes.get(key)
      const opened = queue?.shift()
      if (opened) holds.push(fill.time - opened)
    }
  }
  const avgHoldMinutes = holds.length
    ? round(holds.reduce((a, b) => a + b, 0) / holds.length / 60_000, 0)
    : null

  const pnlByCoin = new Map<string, number>()
  for (const fill of closes) {
    pnlByCoin.set(
      fill.coin,
      (pnlByCoin.get(fill.coin) ?? 0) + Math.abs(Number(fill.closedPnl || 0)),
    )
  }
  const totalAbsPnl = [...pnlByCoin.values()].reduce((a, b) => a + b, 0)
  const topEntry = [...pnlByCoin.entries()].sort((a, b) => b[1] - a[1])[0]
  const pnlConcentration =
    totalAbsPnl > 0 && topEntry ? round((topEntry[1] / totalAbsPnl) * 100, 1) : null
  const topCoin = topEntry?.[0] ?? null

  const { style, confidence } = classify(
    accountValue,
    fillsPerDay,
    coins.size,
    openPositions.length,
    winRate,
    avgFillIntervalMinutes,
    avgHoldMinutes,
    twoSidedRatio,
    list.length,
  )

  const observations = [
    `Account value $${accountValue.toLocaleString()} · 30d PnL ${
      monthPnl === null ? "—" : `$${monthPnl.toLocaleString()}`
    } · 30d volume ${monthVolume === null ? "—" : `$${monthVolume.toLocaleString()}`}`,
    `${list.length} recent fills over ${sampledDays.toFixed(1)} days · ${coins.size} coins · ${openPositions.length} open positions`,
    `Opens: ${openLongs} long / ${openShorts} short · closed win rate ${
      winRate === null ? "—" : `${winRate}%`
    } · realized sample PnL ${closedPnl === null ? "—" : `$${closedPnl}`}`,
    `Average fill interval ${avgFillIntervalMinutes === null ? "—" : `${avgFillIntervalMinutes.toFixed(0)} min`} · average hold ${avgHoldMinutes === null ? "—" : `${avgHoldMinutes} min`} · largest position ${
      largestPositionUsd === null ? "—" : `$${largestPositionUsd.toLocaleString()}`
    }`,
    `Two-sided open ratio ${(twoSidedRatio * 100).toFixed(0)}% · PnL concentration ${
      pnlConcentration === null ? "—" : `${pnlConcentration}%`
    }${topCoin ? ` in ${topCoin}` : ""}`,
  ]

  const hypothesis =
    style === "high-frequency / market-making-like"
      ? "Hypothesis: fast two-sided fills fit a market-making/mean-reversion book; test short-horizon (1–4h) reversal with tight inventory limits."
      : style === "high-turnover multi-position book"
        ? "Hypothesis: many concurrent positions and high turnover fit a relative-value/portfolio book; test cross-sectional or pairs logic, not a single-asset signal."
        : style === "multi-position portfolio"
          ? "Hypothesis: many positions with lower turnover fit a portfolio/allocation book; test risk-parity or funding/basis baskets."
          : style === "high-frequency directional/scalp"
            ? "Hypothesis: fast one-sided fills fit a short-horizon momentum/scalp book; test 1–4h breakout or momentum with tight stops."
            : style === "directional position trader"
              ? "Hypothesis: concentrated coins and few positions fit a trend/position book; test 1–7 day momentum or breakout rules."
              : style === "short-horizon reversal"
                ? "Hypothesis: quick closes and a high win rate fit a mean-reversion/scalp book; test z-score entries with tight stops."
                : "Insufficient public fill evidence for a confident hypothesis; track longer and compare with price/funding regimes."

  const mapped = buildTraderHypothesis({
    style,
    avgHoldMinutes,
    positions: openPositions.length,
  })

  const profile: TraderProfile = {
    address: normalized,
    label: seed?.label ?? `${normalized.slice(0, 6)}…${normalized.slice(-4)}`,
    note: seed?.note,
    accountValue: round(accountValue),
    monthPnl: monthPnl === null ? null : round(monthPnl),
    monthVolume: monthVolume === null ? null : round(monthVolume),
    positions: openPositions.length,
    fillsSampled: list.length,
    sampledDays: round(sampledDays, 1),
    fillsPerDay: round(fillsPerDay, 1),
    uniqueCoins: coins.size,
    openLongs,
    openShorts,
    winRate,
    closedPnl,
    avgFillIntervalMinutes: avgFillIntervalMinutes === null ? null : round(avgFillIntervalMinutes, 0),
    avgHoldMinutes,
    twoSidedRatio,
    pnlConcentration,
    topCoin,
    largestPositionUsd: largestPositionUsd === null ? null : round(largestPositionUsd),
    style,
    confidence,
    observations,
    hypothesis,
    suggestedFamily: mapped.family,
    suggestedLookback: mapped.lookback,
    hypothesisSupported: mapped.supported,
    hypothesisReason: mapped.reason,
    hypothesisParams: mapped.params,
  }

  cache.set(normalized.toLowerCase(), { at: Date.now(), profile })
  return profile
}

export async function getTrackedTraderProfiles(addresses?: string[]): Promise<TraderProfile[]> {
  const targets = addresses?.length
    ? addresses.map((address) => normalizeTraderAddress(address)).filter((x): x is string => Boolean(x))
    : TRACKED_TRADERS.map((item) => item.address)

  const results: TraderProfile[] = []
  for (const address of targets) {
    try {
      results.push(await profileTrader(address))
    } catch {
      // One bad address must not hide the rest.
    }
  }
  return results
}

export async function ensureTrackedTraders(): Promise<void> {
  for (const seed of TRACKED_TRADERS) {
    const address = seed.address.toLowerCase()
    const existing = await prisma.trackedTrader.findUnique({
      where: { address },
      select: { source: true },
    })
    if (existing?.source === "manual") continue
    await prisma.trackedTrader.upsert({
      where: { address },
      create: {
        address,
        label: seed.label,
        note: seed.note ?? null,
        source: "seed",
      },
      update: {
        label: seed.label,
        note: seed.note ?? null,
        source: "seed",
        active: true,
      },
    })
  }
}

export async function addTrackedTrader(
  address: string,
  label?: string,
  note?: string,
): Promise<TraderProfile> {
  const normalized = normalizeTraderAddress(address)
  if (!normalized) throw new Error("Enter a valid 0x address")
  const profile = await profileTrader(normalized)
  await prisma.trackedTrader.upsert({
    where: { address: normalized.toLowerCase() },
    create: {
      address: normalized.toLowerCase(),
      label: label?.trim() || profile.label,
      note: note?.trim() || profile.note || null,
      source: "manual",
    },
    update: {
      label: label?.trim() || profile.label,
      note: note?.trim() || profile.note || null,
      source: "manual",
      active: true,
    },
  })
  return profile
}

export async function saveTraderSnapshot(profile: TraderProfile): Promise<void> {
  const tracked = await prisma.trackedTrader.findUnique({
    where: { address: profile.address.toLowerCase() },
    select: { id: true },
  })
  if (!tracked) return

  await prisma.traderSnapshot.create({
    data: {
      tracked_trader_id: tracked.id,
      address: profile.address.toLowerCase(),
      equity: profile.accountValue,
      month_pnl: profile.monthPnl,
      month_volume: profile.monthVolume,
      positions: profile.positions,
      fills_sampled: profile.fillsSampled,
      sampled_days: profile.sampledDays,
      fills_per_day: profile.fillsPerDay,
      unique_coins: profile.uniqueCoins,
      open_longs: profile.openLongs,
      open_shorts: profile.openShorts,
      win_rate: profile.winRate,
      closed_pnl: profile.closedPnl,
      avg_fill_interval_minutes: profile.avgFillIntervalMinutes,
      largest_position_usd: profile.largestPositionUsd,
      style: profile.style,
      confidence: profile.confidence,
      metrics: {
        avgHoldMinutes: profile.avgHoldMinutes,
        twoSidedRatio: profile.twoSidedRatio,
        pnlConcentration: profile.pnlConcentration,
        topCoin: profile.topCoin,
        hypothesis: profile.hypothesis,
      } as Prisma.InputJsonValue,
    },
  })
}

export async function getTraderHistory(
  address: string,
  limit = 30,
): Promise<Array<{ capturedAt: string; equity: number; monthPnl: number | null }>> {
  const normalized = normalizeTraderAddress(address)
  if (!normalized) return []
  const rows = await prisma.traderSnapshot.findMany({
    where: { address: normalized.toLowerCase() },
    orderBy: { captured_at: "desc" },
    take: Math.min(90, Math.max(1, limit)),
    select: { captured_at: true, equity: true, month_pnl: true },
  })
  return rows.map((row) => ({
    capturedAt: row.captured_at.toISOString(),
    equity: row.equity,
    monthPnl: row.month_pnl,
  }))
}

export async function snapshotTrackedTraders(): Promise<{
  captured: number
  failed: number
}> {
  await ensureTrackedTraders()
  const tracked = await prisma.trackedTrader.findMany({
    where: { active: true },
    select: { address: true },
    orderBy: { updated_at: "asc" },
    take: 20,
  })

  let captured = 0
  let failed = 0
  for (const item of tracked) {
    try {
      const profile = await profileTrader(item.address)
      await saveTraderSnapshot(profile)
      captured += 1
    } catch {
      failed += 1
    }
  }
  return { captured, failed }
}
