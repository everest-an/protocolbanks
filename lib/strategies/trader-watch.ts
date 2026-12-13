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
  | "high-frequency / likely market maker"
  | "multi-position / likely market maker or portfolio"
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
  largestPositionUsd: number | null
  style: TraderStyle
  confidence: "low" | "medium" | "high"
  observations: string[]
  hypothesis: string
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
): { style: TraderStyle; confidence: TraderProfile["confidence"] } {
  if (accountValue <= 0) return { style: "inactive / withdrawn", confidence: "high" }
  if (fillsPerDay > 100 && uniqueCoins >= 10) {
    return { style: "high-frequency / likely market maker", confidence: "medium" }
  }
  if (positions >= 10) {
    return {
      style: "multi-position / likely market maker or portfolio",
      confidence: "medium",
    }
  }
  if (uniqueCoins <= 3 && positions <= 3) {
    return { style: "directional position trader", confidence: "medium" }
  }
  if (winRate !== null && winRate > 55 && avgInterval !== null && avgInterval < 90) {
    return { style: "short-horizon reversal", confidence: "low" }
  }
  return { style: "mixed / insufficient data", confidence: "low" }
}

export function normalizeTraderAddress(value: string): string | null {
  const address = value.trim()
  return ADDRESS_RE.test(address) ? address : null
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

  const { style, confidence } = classify(
    accountValue,
    fillsPerDay,
    coins.size,
    openPositions.length,
    winRate,
    avgFillIntervalMinutes,
  )

  const observations = [
    `Account value $${accountValue.toLocaleString()} · 30d PnL ${
      monthPnl === null ? "—" : `$${monthPnl.toLocaleString()}`
    } · 30d volume ${monthVolume === null ? "—" : `$${monthVolume.toLocaleString()}`}`,
    `${list.length} recent fills over ${sampledDays.toFixed(1)} days · ${coins.size} coins · ${openPositions.length} open positions`,
    `Opens: ${openLongs} long / ${openShorts} short · closed win rate ${
      winRate === null ? "—" : `${winRate}%`
    } · realized sample PnL ${closedPnl === null ? "—" : `$${closedPnl}`}`,
    `Average fill interval ${avgFillIntervalMinutes === null ? "—" : `${avgFillIntervalMinutes.toFixed(0)} min`} · largest position ${
      largestPositionUsd === null ? "—" : `$${largestPositionUsd.toLocaleString()}`
    }`,
  ]

  const hypothesis =
    style === "high-frequency / likely market maker"
      ? "Hypothesis: high fill count and broad coin coverage fit a market-making/mean-reversion book; test short-horizon (1–4h) reversal with tight inventory limits."
      : style === "multi-position / likely market maker or portfolio"
        ? "Hypothesis: many concurrent positions fit a relative-value/portfolio book; test cross-sectional or pairs logic rather than a single-asset signal."
        : style === "directional position trader"
          ? "Hypothesis: concentrated coins and few positions fit a trend/position book; test 1–7 day momentum or breakout rules."
          : style === "short-horizon reversal"
            ? "Hypothesis: quick closes and a high win rate fit a mean-reversion/scalp book; test z-score entries with tight stops."
            : "Insufficient public fill evidence for a confident hypothesis; track longer and compare with price/funding regimes."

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
    largestPositionUsd: largestPositionUsd === null ? null : round(largestPositionUsd),
    style,
    confidence,
    observations,
    hypothesis,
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
