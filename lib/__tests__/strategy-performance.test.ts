import {
  CONFIDENCE_K,
  PERFORMANCE_METHODOLOGY,
  PERFORMANCE_WINDOWS,
  computePerformance,
  computePerformanceWindows,
  isPerformanceWindow,
  maxDrawdownPct,
  tradeConfidence,
} from "@/lib/strategies/performance"
import {
  LEADERBOARD_DISCLAIMER,
  leaderboardFilename,
  leaderboardToCsv,
  parseLeaderboardQuery,
  rankLeaderboardEntries,
  type StrategyLeaderboard,
  type StrategyLeaderboardEntry,
} from "@/lib/strategies/leaderboard"
import { buildLeaderboardPdf } from "@/lib/strategies/leaderboard-pdf"
import { BRAND_LOGO_URL, BRAND_WEBSITE } from "@/lib/strategies/report-brand"

const NOW = new Date("2026-12-28T00:00:00.000Z")

function trade(pnl: number, openedAt: string, closedAt: string, fees = 0) {
  return { pnl, fees, openedAt, closedAt }
}

function makeEntry(overrides: Partial<StrategyLeaderboardEntry> & { name: string }): StrategyLeaderboardEntry {
  const metrics = computePerformance({
    trades: [
      trade(20, "2026-12-01T00:00:00Z", "2026-12-02T00:00:00Z"),
      trade(-5, "2026-12-03T00:00:00Z", "2026-12-04T00:00:00Z"),
      trade(10, "2026-12-05T00:00:00Z", "2026-12-06T00:00:00Z"),
      trade(15, "2026-12-07T00:00:00Z", "2026-12-08T00:00:00Z"),
      trade(8, "2026-12-09T00:00:00Z", "2026-12-10T00:00:00Z"),
    ],
    startingEquity: 100,
    window: "30d",
    now: NOW,
  })
  const windows = Object.fromEntries(PERFORMANCE_WINDOWS.map((w) => [w, metrics])) as StrategyLeaderboardEntry["windows"]
  return {
    id: overrides.name,
    rank: null,
    ranked: false,
    unrankedReason: null,
    definitionId: null,
    definitionSlug: null,
    profileUrl: null,
    candidateId: "cand-1",
    candidateName: "Momentum v1",
    deploymentId: "dep-1",
    provider: "rules",
    model: "momentum-baseline",
    family: "momentum",
    stage: "paper",
    mode: "paper",
    status: "active",
    promotionStatus: "none",
    proposalSource: "rules",
    paramsLabel: "momentum",
    rationale: null,
    hypothesis: null,
    statedConfidence: null,
    budgetUsd: 100,
    startedAt: "2026-12-01T00:00:00.000Z",
    openTrades: 0,
    verifiable: false,
    metrics,
    windows,
    ...overrides,
  }
}

describe("performance engine", () => {
  it("computes ROI, MDD, Sharpe, win rate, profit factor, Calmar and confidence from an equity curve", () => {
    const equity = [
      { t: "2026-12-21T00:00:00Z", v: 1000 },
      { t: "2026-12-22T00:00:00Z", v: 1100 },
      { t: "2026-12-23T00:00:00Z", v: 990 },
      { t: "2026-12-24T00:00:00Z", v: 1050 },
      { t: "2026-12-25T00:00:00Z", v: 1200 },
    ]
    const m = computePerformance({
      trades: [
        trade(100, "2026-12-21T00:01:00Z", "2026-12-22T00:01:00Z", 1),
        trade(-110, "2026-12-22T00:01:00Z", "2026-12-23T00:01:00Z", 1),
        trade(60, "2026-12-23T00:01:00Z", "2026-12-24T00:01:00Z", 1),
        trade(150, "2026-12-24T00:01:00Z", "2026-12-25T00:01:00Z", 1),
      ],
      equity,
      startingEquity: 1000,
      window: "7d",
      now: NOW,
    })

    expect(m.window).toBe("7d")
    expect(m.equitySource).toBe("snapshot")
    expect(m.startingEquity).toBe(1000)
    expect(m.endingEquity).toBe(1200)
    expect(m.roiPct).toBeCloseTo(20, 2)
    expect(m.maxDrawdownPct).toBeCloseTo(10, 2)
    expect(m.netPnl).toBeCloseTo(200, 2)
    expect(m.fees).toBe(4)
    expect(m.winRate).toBeCloseTo(75, 1)
    expect(m.profitFactor).toBeCloseTo(310 / 110, 1)
    expect(m.calmar).not.toBeNull()
    expect(m.calmar!).toBeGreaterThan(0)
    expect(m.sharpe).not.toBeNull()
    expect(m.trades).toBe(4)
    expect(m.wins).toBe(3)
    expect(m.losses).toBe(1)
    expect(m.breakeven).toBe(0)
    expect(m.avgWin).toBeCloseTo(103.33, 1)
    expect(m.avgLoss).toBeCloseTo(110, 1)
    expect(m.avgHoldingHours).toBeCloseTo(24, 1)
    expect(m.monthlyConsistency).toBe(100)
    expect(m.confidence).toBeCloseTo(4 / (4 + CONFIDENCE_K), 4)
    expect(m.lowSample).toBe(true)
    expect(m.riskAdjustedScore).toBeCloseTo(2, 2)
  })

  it("isolates trailing windows and uses the last snapshot at or before the cutoff as baseline", () => {
    const equity = [
      { t: "2026-12-01T00:00:00Z", v: 1000 },
      { t: "2026-12-10T00:00:00Z", v: 900 },
      { t: "2026-12-22T00:00:00Z", v: 950 },
      { t: "2026-12-27T00:00:00Z", v: 1050 },
    ]
    const trades = [
      trade(100, "2026-12-11T00:00:00Z", "2026-12-12T00:00:00Z"),
      trade(50, "2026-12-23T00:00:00Z", "2026-12-24T00:00:00Z"),
    ]
    const week = computePerformance({ trades, equity, startingEquity: 1000, window: "7d", now: NOW })
    const month = computePerformance({ trades, equity, startingEquity: 1000, window: "30d", now: NOW })

    expect(week.trades).toBe(1)
    expect(week.netPnl).toBe(50)
    // No snapshot exists between 2026-12-10 and the 7d cutoff (2026-12-21),
    // so the last known equity at/before the cutoff is the window baseline.
    expect(week.windowStart).toBe("2026-12-10T00:00:00.000Z")
    expect(week.roiPct).toBeCloseTo(((1050 - 900) / 900) * 100, 2)
    expect(month.trades).toBe(2)
    expect(month.netPnl).toBe(150)
    expect(month.windowStart).toBe("2026-12-01T00:00:00.000Z")
  })

  it("falls back to a realized equity curve from startingEquity when no snapshots exist", () => {
    const m = computePerformance({
      trades: [
        trade(50, "2026-12-20T00:00:00Z", "2026-12-21T00:00:00Z"),
        trade(-20, "2026-12-22T00:00:00Z", "2026-12-23T00:00:00Z"),
        trade(10, "2026-12-24T00:00:00Z", "2026-12-25T00:00:00Z"),
      ],
      startingEquity: 100,
      window: "30d",
      now: NOW,
    })
    expect(m.equitySource).toBe("realized_trades")
    expect(m.startingEquity).toBe(100)
    expect(m.endingEquity).toBe(140)
    expect(m.roiPct).toBe(40)
    // 100 -> 150 -> 130 -> 140; worst peak-to-trough = 20/150 = 13.333%
    expect(m.maxDrawdownPct).toBeCloseTo(13.33, 1)
    expect(m.netPnl).toBe(40)
  })

  it("handles no equity data without inventing ROI or Sharpe", () => {
    const m = computePerformance({
      trades: [trade(10, "2026-12-20T00:00:00Z", "2026-12-21T00:00:00Z")],
      window: "30d",
      now: NOW,
    })
    expect(m.equitySource).toBe("none")
    expect(m.startingEquity).toBeNull()
    expect(m.endingEquity).toBeNull()
    expect(m.roiPct).toBeNull()
    expect(m.sharpe).toBeNull()
    expect(m.calmar).toBeNull()
    expect(m.riskAdjustedScore).toBeNull()
    expect(m.netPnl).toBe(10)
    expect(m.maxDrawdownPct).toBe(0)
  })

  it("returns null profit factor when there are no losing trades and tracks monthly consistency", () => {
    const m = computePerformance({
      trades: [
        trade(10, "2026-10-01T00:00:00Z", "2026-10-02T00:00:00Z"),
        trade(20, "2026-11-01T00:00:00Z", "2026-11-02T00:00:00Z"),
        trade(-5, "2026-12-01T00:00:00Z", "2026-12-02T00:00:00Z"),
      ],
      startingEquity: 100,
      window: "all",
      now: NOW,
    })
    expect(m.profitFactor).toBeCloseTo(30 / 5, 2)
    expect(m.monthlyConsistency).toBeCloseTo((2 / 3) * 100, 1)

    const noLoss = computePerformance({
      trades: [trade(10, "2026-12-01T00:00:00Z", "2026-12-02T00:00:00Z")],
      startingEquity: 100,
      window: "all",
      now: NOW,
    })
    expect(noLoss.profitFactor).toBeNull()
  })

  it("gives confidence 0.5 at 50 trades and marks 20+ trades as not low-sample", () => {
    expect(tradeConfidence(0)).toBe(0)
    expect(tradeConfidence(50)).toBe(0.5)
    expect(tradeConfidence(-1)).toBe(0)
    const trades = Array.from({ length: 20 }, (_, i) =>
      trade(i % 2 === 0 ? 1 : -0.5, `2026-12-${String((i % 20) + 1).padStart(2, "0")}T00:00:00Z`, `2026-12-${String((i % 20) + 1).padStart(2, "0")}T01:00:00Z`),
    )
    const m = computePerformance({ trades, startingEquity: 100, window: "30d", now: NOW })
    expect(m.trades).toBe(20)
    expect(m.lowSample).toBe(false)
    expect(m.confidence).toBeCloseTo(20 / 70, 4)
  })

  it("computes max drawdown and all five windows independently", () => {
    expect(maxDrawdownPct([{ v: 100 }, { v: 120 }, { v: 90 }, { v: 130 }])).toBeCloseTo(25, 6)
    const windows = computePerformanceWindows({
      trades: [trade(10, "2026-12-20T00:00:00Z", "2026-12-21T00:00:00Z")],
      startingEquity: 100,
      now: NOW,
    })
    expect(Object.keys(windows)).toEqual([...PERFORMANCE_WINDOWS])
    expect(isPerformanceWindow("30d")).toBe(true)
    expect(isPerformanceWindow("365d")).toBe(false)
  })
})

describe("leaderboard ranking", () => {
  it("ranks eligible entries first and explains unranked entries", () => {
    const good = makeEntry({ name: "Good", metrics: { ...makeEntry({ name: "x" }).metrics, riskAdjustedScore: 2.5, netPnl: 20 } })
    const better = makeEntry({ name: "Better", metrics: { ...makeEntry({ name: "x" }).metrics, riskAdjustedScore: 4, netPnl: 15 } })
    const fallback = makeEntry({ name: "Fallback", proposalSource: "fallback" })
    const thin = makeEntry({
      name: "Thin",
      metrics: { ...makeEntry({ name: "x" }).metrics, trades: 2 },
    })
    const ranked = rankLeaderboardEntries([good, fallback, thin, better], "score")
    expect(ranked.map((e) => e.name)).toEqual(["Better", "Good", "Fallback", "Thin"])
    expect(ranked[0].rank).toBe(1)
    expect(ranked[1].rank).toBe(2)
    expect(ranked[2].rank).toBeNull()
    expect(ranked[2].unrankedReason).toMatch(/fallback/)
    expect(ranked[3].unrankedReason).toMatch(/fewer than/)
  })

  it("sorts drawdown ascending (lower is better)", () => {
    const low = makeEntry({ name: "LowDD", metrics: { ...makeEntry({ name: "x" }).metrics, maxDrawdownPct: 3 } })
    const high = makeEntry({ name: "HighDD", metrics: { ...makeEntry({ name: "x" }).metrics, maxDrawdownPct: 12 } })
    const ranked = rankLeaderboardEntries([high, low], "drawdown")
    expect(ranked.map((e) => e.name)).toEqual(["LowDD", "HighDD"])
  })
})

describe("leaderboard exports", () => {
  function sampleReport(): StrategyLeaderboard {
    const entries = rankLeaderboardEntries(
      [
        makeEntry({
          name: "Momentum, One",
          proposalSource: "rules",
          definitionId: "def-1",
          definitionSlug: "momentum-one",
          profileUrl: `${BRAND_WEBSITE}/strategy/momentum-one`,
        }),
        makeEntry({ name: "Fallback Seat", proposalSource: "fallback" }),
      ],
      "score",
    )
    return {
      generatedAt: NOW.toISOString(),
      window: "30d",
      sort: "score",
      methodology: PERFORMANCE_METHODOLOGY,
      disclaimer: LEADERBOARD_DISCLAIMER,
      entries,
    }
  }

  it("parses query parameters with safe defaults and bounds", () => {
    expect(parseLeaderboardQuery({ window: "7d", sort: "sharpe", limit: "500" })).toEqual({
      window: "7d",
      sort: "sharpe",
      limit: 200,
    })
    expect(parseLeaderboardQuery({ window: "bad", sort: "bad", limit: "-2" })).toEqual({
      window: "30d",
      sort: "score",
      limit: 1,
    })
  })

  it("exports a branded CSV with logo, website, methodology and escaped rows", () => {
    const report = sampleReport()
    const csv = leaderboardToCsv(report)
    expect(csv).toContain("ProtocolBANKS — Strategy Leaderboard Report")
    expect(csv).toContain(`Website,${BRAND_WEBSITE}`)
    expect(csv).toContain(`Logo,${BRAND_LOGO_URL}`)
    expect(csv).toContain("Methodology")
    expect(csv).toContain('"Momentum, One"')
    expect(csv).toContain(`${BRAND_WEBSITE}/strategy/momentum-one`)
    expect(csv).toContain("Profile URL")
    expect(csv).toContain(leaderboardFilename(report, "csv"))
    expect(leaderboardFilename(report, "csv")).toBe("protocolbanks-strategy-leaderboard-30d-2026-12-28.csv")
  })

  it("builds a branded PDF report", () => {
    const pdf = buildLeaderboardPdf(sampleReport())
    expect(pdf.byteLength).toBeGreaterThan(2000)
    expect(Buffer.from(pdf.slice(0, 5)).toString("utf8")).toBe("%PDF-")
    expect(leaderboardFilename(sampleReport(), "pdf")).toBe("protocolbanks-strategy-leaderboard-30d-2026-12-28.pdf")
  })
})
