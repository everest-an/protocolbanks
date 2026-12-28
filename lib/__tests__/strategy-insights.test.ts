import {
  STRATEGY_DAILY_HASHTAGS,
  buildStrategyLabDaily,
  compactUsd,
  hongKongDateString,
  shortTraderAddress,
  signedPct,
  type DailyWhaleSnapshotInput,
} from "@/lib/strategies/insights"
import type { StrategyLeaderboard, StrategyLeaderboardEntry } from "@/lib/strategies/leaderboard"
import { PERFORMANCE_METHODOLOGY } from "@/lib/strategies/performance"

const NOW = new Date("2026-12-28T07:00:00.000Z")

function entry(overrides: {
  name: string
  rank: number | null
  ranked: boolean
  roiPct: number
  netPnl: number
  fees?: number
  trades: number
  winRate: number
  maxDrawdownPct?: number
  proposalSource?: string
  unrankedReason?: string | null
}): StrategyLeaderboardEntry {
  return {
    id: `seat-${overrides.name}`,
    rank: overrides.rank,
    ranked: overrides.ranked,
    unrankedReason: overrides.unrankedReason ?? null,
    name: overrides.name,
    definitionId: `def-${overrides.name}`,
    definitionSlug: overrides.name,
    profileUrl: `https://www.protocolbanks.com/strategy/${overrides.name}`,
    candidateId: "cand-1",
    candidateName: overrides.name,
    deploymentId: "dep-1",
    provider: "rules",
    model: "baseline",
    family: "momentum",
    stage: "paper",
    mode: "paper",
    status: "active",
    promotionStatus: "none",
    proposalSource: overrides.proposalSource ?? "rule",
    paramsLabel: "momentum",
    rationale: null,
    hypothesis: null,
    statedConfidence: null,
    budgetUsd: 500,
    startedAt: "2026-12-01T00:00:00.000Z",
    openTrades: 0,
    verifiable: false,
    metrics: {
      window: "30d",
      windowStart: "2026-11-28T00:00:00.000Z",
      windowEnd: NOW.toISOString(),
      startingEquity: 500,
      endingEquity: 500 + overrides.netPnl,
      netPnl: overrides.netPnl,
      fees: overrides.fees ?? 3,
      roiPct: overrides.roiPct,
      maxDrawdownPct: overrides.maxDrawdownPct ?? 1,
      sharpe: overrides.roiPct > 0 ? 11 : -11,
      winRate: overrides.winRate,
      profitFactor: 1.5,
      calmar: null,
      riskAdjustedScore: overrides.roiPct / Math.max(1, overrides.maxDrawdownPct ?? 1),
      trades: overrides.trades,
      wins: Math.round((overrides.winRate / 100) * overrides.trades),
      losses: overrides.trades - Math.round((overrides.winRate / 100) * overrides.trades),
      breakeven: 0,
      grossProfit: 20,
      grossLoss: 10,
      avgWin: 2,
      avgLoss: -1,
      avgHoldingHours: 4,
      monthlyConsistency: 50,
      confidence: overrides.trades / (overrides.trades + 50),
      lowSample: overrides.trades < 20,
      equitySource: "snapshot",
    },
    windows: {} as StrategyLeaderboardEntry["windows"],
  }
}

function leaderboard(entries: StrategyLeaderboardEntry[]): StrategyLeaderboard {
  return {
    generatedAt: NOW.toISOString(),
    window: "30d",
    sort: "score",
    methodology: PERFORMANCE_METHODOLOGY,
    disclaimer: "disclaimer",
    entries,
  }
}

function whale(overrides: Partial<DailyWhaleSnapshotInput> & { label: string; address: string }): DailyWhaleSnapshotInput {
  return {
    note: null,
    snapshotAt: new Date("2026-12-28T05:15:00.000Z"),
    equity: 1_000_000,
    monthPnl: 100_000,
    monthVolume: 5_000_000,
    positions: 5,
    winRate: 55,
    style: "multi-position portfolio",
    confidence: "low",
    metrics: { topCoin: "BTC" },
    previous: {
      snapshotAt: new Date("2026-12-27T05:15:00.000Z"),
      equity: 900_000,
      monthPnl: 80_000,
    },
    ...overrides,
  }
}

describe("strategy lab daily insights", () => {
  const board = leaderboard([
    entry({ name: "rules-mean-reversion", rank: 1, ranked: true, roiPct: 2.18, netPnl: 10.61, trades: 26, winRate: 61.54, fees: 2.5 }),
    entry({ name: "nemotron-nano", rank: 2, ranked: true, roiPct: -1.92, netPnl: -9.59, trades: 22, winRate: 27.27, fees: 2.2 }),
    entry({ name: "rules-momentum", rank: 3, ranked: true, roiPct: -3.17, netPnl: -15.11, trades: 35, winRate: 25.71, fees: 3.1 }),
    entry({
      name: "deepseek-chat",
      rank: null,
      ranked: false,
      roiPct: 0,
      netPnl: 0,
      trades: 0,
      winRate: 0,
      fees: 0,
      proposalSource: "llm",
      unrankedReason: "fewer than 5 closed trades in this window",
    }),
    entry({
      name: "lfm-3",
      rank: null,
      ranked: false,
      roiPct: -3.27,
      netPnl: -15.67,
      trades: 36,
      winRate: 25,
      fees: 0,
      proposalSource: "fallback",
      unrankedReason: "fallback seat",
    }),
  ])

  const whales: DailyWhaleSnapshotInput[] = [
    whale({
      label: "BobbyBigSize",
      address: "0x7fdafde5cfb5465924316eced2d3715494c517d1",
      equity: 22_164_653,
      monthPnl: 19_892_257,
      positions: 35,
      previous: { snapshotAt: new Date("2026-12-27T05:15:00.000Z"), equity: 21_000_000, monthPnl: 19_000_000 },
    }),
    whale({
      label: "Vault leader",
      address: "0xf517639a8872e756ac98d3c65507d2ebc25cc032",
      equity: 9_285_351,
      monthPnl: 4_380_451,
      positions: 16,
    }),
    whale({
      label: "High-volume account",
      address: "0xf5d81a135f756ca16544e53c20fc20643ec3ad53",
      equity: 365_000,
      monthPnl: -86_050,
      positions: 40,
      style: "high-turnover multi-position book",
    }),
    whale({
      label: "High-ROI small account",
      address: "0x024294c53a69c1e6b39810b3fac87385752fffa1",
      equity: 0,
      monthPnl: 8_883_077,
      positions: 0,
      style: "inactive / withdrawn",
      confidence: "high",
      previous: null,
    }),
  ]

  it("aggregates whale snapshot concentration, deltas and privacy-safe rows", () => {
    const daily = buildStrategyLabDaily({
      generatedAt: NOW,
      window: "30d",
      leaderboard: board,
      whaleSnapshots: whales,
    })
    expect(daily.date).toBe("2026-12-28")
    expect(daily.whales.tracked).toBe(4)
    expect(daily.whales.withEquity).toBe(3)
    expect(daily.whales.withdrawn).toBe(1)
    expect(daily.whales.totalEquity).toBeCloseTo(31_815_004, 2)
    expect(daily.whales.top2SharePct).toBeGreaterThan(98)
    expect(daily.whales.snapshotDate).toBe("2026-12-28")
    expect(daily.whales.rows[0].label).toBe("BobbyBigSize")
    expect(daily.whales.rows[0].equityDelta).toBe(1_164_653)
    expect(daily.whales.rows[0].monthPnlDelta).toBe(892_257)
    expect(daily.whales.rows[0].shortAddress).toBe("0x7fda…17d1")
    expect(daily.whales.rows[0].topCoin).toBe("BTC")
    // Full addresses never appear in the public brief.
    const json = JSON.stringify(daily)
    expect(json).not.toContain("7fdafde5cfb5465924316eced2d3715494c517d1")
    expect(json).not.toContain("f517639a8872e756ac98d3c65507d2ebc25cc032")
    expect(daily.whales.insights.join(" ")).toMatch(/Top 2 tracked books/)
    expect(daily.whales.insights.join(" ")).toMatch(/headline PnL is not withdrawable capital/)
  })

  it("aggregates strategy competition data, rankability and honest caveats", () => {
    const daily = buildStrategyLabDaily({
      generatedAt: NOW,
      window: "30d",
      leaderboard: board,
      whaleSnapshots: whales,
    })
    expect(daily.strategy.totalSeats).toBe(5)
    expect(daily.strategy.rankedSeats).toBe(3)
    expect(daily.strategy.unrankedSeats).toBe(2)
    expect(daily.strategy.totalTrades).toBe(119)
    expect(daily.strategy.totalFees).toBeCloseTo(7.8, 2)
    expect(daily.strategy.totalNetPnl).toBeCloseTo(-29.76, 2)
    expect(daily.strategy.top?.name).toBe("rules-mean-reversion")
    expect(daily.strategy.top?.roiPct).toBe(2.18)
    expect(daily.strategy.rows.map((row) => row.ranked)).toEqual([true, true, true, false, false])
    expect(daily.strategy.rows[3].unrankedReason).toMatch(/fewer than 5/)
    const text = daily.strategy.insights.join(" ")
    expect(text).toMatch(/Top rankable seat: rules-mean-reversion/)
    expect(text).toMatch(/3 of 5 paper seats are rankable/)
    expect(text).toMatch(/hit rate is not edge/)
    expect(text).toMatch(/paper trades paid/)
    expect(daily.viewpoint).toContain(daily.whales.insights[0])
    expect(daily.viewpoint).toContain(daily.strategy.insights[0])
  })

  it("builds a <=280 char post with a required hashtag and a reply with the brief link", () => {
    const daily = buildStrategyLabDaily({
      generatedAt: NOW,
      window: "30d",
      leaderboard: board,
      whaleSnapshots: whales,
    })
    expect(daily.social.postText.length).toBeLessThanOrEqual(280)
    expect(daily.social.postText).toContain("Strategy Lab Daily · 2026-12-28")
    expect(daily.social.postText).toMatch(/Whale watch:/)
    expect(daily.social.postText).toMatch(/Paper league:/)
    expect(daily.social.postText).not.toMatch(/https?:\/\//i)
    // Every post must carry at least one relevant hashtag.
    expect(daily.social.postText).toMatch(/#[A-Za-z0-9_]+/)
    expect(daily.social.postText).toContain(STRATEGY_DAILY_HASHTAGS)
    expect(daily.social.replyText).toContain("https://www.protocolbanks.com/strategy/daily")
    expect(daily.disclaimer).toMatch(/not investment advice/i)
    expect(daily.disclaimer).toMatch(/not copy trading/i)
  })

  it("keeps the post under 280 chars with a hashtag even with long strategy names", () => {
    const longName = "a-very-long-strategy-name-that-goes-on-and-on-forever-and-ever-1234567890"
    const daily = buildStrategyLabDaily({
      generatedAt: NOW,
      window: "7d",
      leaderboard: leaderboard([
        entry({ name: longName, rank: 1, ranked: true, roiPct: 12.34, netPnl: 61.7, trades: 30, winRate: 70 }),
      ]),
      whaleSnapshots: whales,
    })
    expect(daily.social.postText.length).toBeLessThanOrEqual(280)
    expect(daily.social.postText).toMatch(/#[A-Za-z0-9_]+/)
    expect(daily.social.replyText).toContain("/strategy/daily?window=7d")
  })

  it("handles empty upstream data without NaN or invented numbers", () => {
    const daily = buildStrategyLabDaily({
      generatedAt: NOW,
      window: "30d",
      leaderboard: leaderboard([]),
      whaleSnapshots: [],
    })
    expect(daily.whales.tracked).toBe(0)
    expect(daily.whales.totalEquity).toBe(0)
    expect(daily.whales.top2SharePct).toBeNull()
    expect(daily.strategy.top).toBeNull()
    expect(daily.strategy.insights.join(" ")).toMatch(/No seat is rankable/)
    expect(daily.whales.headline).toMatch(/No tracked whale snapshots yet/)
    expect(daily.headline).not.toMatch(/NaN|Infinity/)
    expect(daily.social.postText.length).toBeLessThanOrEqual(280)
    expect(daily.social.postText).toMatch(/#[A-Za-z0-9_]+/)
    expect(() => JSON.stringify(daily)).not.toThrow()
    expect(JSON.stringify(daily)).not.toContain("NaN")
  })
})

describe("insight formatting helpers", () => {
  it("formats compact USD, signed percentages and addresses deterministically", () => {
    expect(compactUsd(22_164_653)).toBe("$22.2M")
    expect(compactUsd(33_280_000)).toBe("$33.3M")
    expect(compactUsd(-86_050)).toBe("-$86.0K")
    expect(compactUsd(0)).toBe("$0")
    expect(signedPct(2.18)).toBe("+2.18%")
    expect(signedPct(-3.17)).toBe("-3.17%")
    expect(signedPct(null)).toBe("—")
    expect(shortTraderAddress("0x7fdafde5cfb5465924316eced2d3715494c517d1")).toBe("0x7fda…17d1")
    expect(hongKongDateString(new Date("2026-12-28T20:00:00.000Z"))).toBe("2026-12-29")
  })
})
