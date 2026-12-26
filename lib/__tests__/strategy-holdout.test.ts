const mockPrisma = {
  strategyCandidate: { findUnique: jest.fn(), update: jest.fn() },
  strategyCompetitionSeat: { findFirst: jest.fn() },
  strategyEvaluation: { findFirst: jest.fn(), count: jest.fn(), create: jest.fn() },
}

jest.mock("@/lib/prisma", () => ({ prisma: mockPrisma }))

import {
  evaluateHoldout,
  runLockedHoldoutCheck,
  splitHoldout,
  splitHoldoutSeries,
} from "@/lib/strategies/holdout"
import type { MarketSeries } from "@/lib/strategies/market-data"

const DAY_MS = 86_400_000
const HOUR_MS = 3_600_000

function dailyBars(days: number): Array<{ t: number }> {
  return Array.from({ length: days }, (_, index) => ({ t: index * DAY_MS }))
}

function risingCoin(coin: string, days: number): MarketSeries {
  const bars = []
  const start = Date.UTC(2026, 0, 1)
  let price = 100
  for (let hour = 0; hour < days * 24; hour += 1) {
    price *= 1.0005
    bars.push({
      t: start + hour * HOUR_MS,
      o: price,
      h: price * 1.0005,
      l: price * 0.9995,
      c: price,
      v: 1_000_000,
      funding: 0,
    })
  }
  return { coin, bars }
}

describe("locked holdout split", () => {
  it("puts the last N days in the holdout and leaves the rest for research", () => {
    const split = splitHoldout(dailyBars(10), { holdoutDays: 4 })
    expect(split).not.toBeNull()
    expect(split!.cutoffMs).toBe(9 * DAY_MS - 4 * DAY_MS)
    expect(split!.research.map((bar) => bar.t)).toEqual([0, DAY_MS, 2 * DAY_MS, 3 * DAY_MS, 4 * DAY_MS])
    expect(split!.holdout.map((bar) => bar.t)).toEqual([
      5 * DAY_MS,
      6 * DAY_MS,
      7 * DAY_MS,
      8 * DAY_MS,
      9 * DAY_MS,
    ])
  })

  it("returns null when there is not enough history for a holdout", () => {
    expect(splitHoldout([], { holdoutDays: 4 })).toBeNull()
    expect(splitHoldout(dailyBars(2), { holdoutDays: 4 })).toBeNull()
    expect(splitHoldout(dailyBars(10), { holdoutDays: 0 })).toBeNull()
  })

  it("splits multiple coins at the same cutoff and requires every coin to have both sides", () => {
    const a = risingCoin("BTC", 20)
    const b = risingCoin("ETH", 20)
    const split = splitHoldoutSeries([a, b], { holdoutDays: 5 })
    expect(split).not.toBeNull()
    const end = a.bars[a.bars.length - 1].t
    expect(split!.cutoffMs).toBe(end - 5 * DAY_MS)
    expect(split!.holdout.every((coin) => coin.bars.every((bar) => bar.t >= split!.cutoffMs))).toBe(true)
    expect(split!.research.every((coin) => coin.bars.every((bar) => bar.t < split!.cutoffMs))).toBe(true)

    const shortCoin = risingCoin("SOL", 2)
    expect(splitHoldoutSeries([a, shortCoin], { holdoutDays: 5 })).toBeNull()
  })
})

describe("holdout evaluation", () => {
  it("evaluates a fixed parameter set only on the holdout slice", () => {
    const market = [risingCoin("BTC", 20), risingCoin("ETH", 20), risingCoin("SOL", 20)]
    const result = evaluateHoldout({
      family: "momentum",
      params: {
        lookback: 24,
        entry: 0.3,
        exit: 0.1,
        takeProfitPct: 0.03,
        stopLossPct: 0.02,
      },
      market,
      holdoutDays: 5,
    })
    expect(result).not.toBeNull()
    const end = market[0].bars[market[0].bars.length - 1].t
    expect(result!.window.cutoffMs).toBe(end - 5 * DAY_MS)
    expect(result!.window.endMs).toBeGreaterThan(result!.window.cutoffMs)
    expect(result!.metrics.coins).toBe(3)
    expect(typeof result!.passed).toBe("boolean")
  })

  it("returns null when the market cannot be split", () => {
    const result = evaluateHoldout({
      family: "momentum",
      params: { lookback: 24, entry: 0.3, exit: 0.1, takeProfitPct: 0.03, stopLossPct: 0.02 },
      market: [risingCoin("BTC", 2)],
      holdoutDays: 5,
    })
    expect(result).toBeNull()
  })
})

const CANDIDATE_ID = "22222222-2222-4222-8222-222222222222"
const PARAMS = { lookback: 24, entry: 0.3, exit: 0.1, takeProfitPct: 0.03, stopLossPct: 0.02 }

function market20(): MarketSeries[] {
  return [risingCoin("BTC", 20), risingCoin("ETH", 20), risingCoin("SOL", 20)]
}

describe("runLockedHoldoutCheck (one-shot + audit row)", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockPrisma.strategyCandidate.findUnique.mockResolvedValue({
      id: CANDIDATE_ID,
      validation_summary: { protocol: "v2-walkforward-gate-2h" },
    })
    mockPrisma.strategyEvaluation.count.mockResolvedValue(0)
    mockPrisma.strategyEvaluation.create.mockResolvedValue({ id: "eval-1" })
    mockPrisma.strategyCandidate.update.mockResolvedValue({ id: CANDIDATE_ID })
    mockPrisma.strategyCompetitionSeat.findFirst.mockResolvedValue({
      family: "momentum",
      params: PARAMS,
    })
    mockPrisma.strategyEvaluation.findFirst.mockResolvedValue(null)
  })

  it("evaluates the holdout once, writes the audit row and merges the summary", async () => {
    const result = await runLockedHoldoutCheck({
      candidateId: CANDIDATE_ID,
      market: market20(),
      holdoutDays: 5,
    })
    expect(result.candidateId).toBe(CANDIDATE_ID)
    expect(result.family).toBe("momentum")
    expect(mockPrisma.strategyEvaluation.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        candidate_id: CANDIDATE_ID,
        window_label: "holdout",
        family: "momentum",
        passed: result.passed,
      }),
    })
    expect(mockPrisma.strategyCandidate.update).toHaveBeenCalledWith({
      where: { id: CANDIDATE_ID },
      data: expect.objectContaining({
        validation_summary: expect.objectContaining({
          protocol: "v2-walkforward-gate-2h",
          holdout: expect.objectContaining({
            protocol: "locked-holdout-v1",
            passed: result.passed,
          }),
        }),
      }),
    })
  })

  it("refuses a second evaluation for the same candidate (one-shot)", async () => {
    mockPrisma.strategyEvaluation.count.mockResolvedValue(1)
    await expect(
      runLockedHoldoutCheck({ candidateId: CANDIDATE_ID, market: market20(), holdoutDays: 5 }),
    ).rejects.toMatchObject({ name: "HoldoutError", status: 409 })
    expect(mockPrisma.strategyEvaluation.create).not.toHaveBeenCalled()
  })

  it("rejects an unknown candidate with 404", async () => {
    mockPrisma.strategyCandidate.findUnique.mockResolvedValue(null)
    await expect(
      runLockedHoldoutCheck({ candidateId: CANDIDATE_ID, market: market20(), holdoutDays: 5 }),
    ).rejects.toMatchObject({ status: 404 })
  })

  it("uses explicit family/params when provided and fails with 503 when the market cannot be split", async () => {
    const result = await runLockedHoldoutCheck({
      candidateId: CANDIDATE_ID,
      family: "momentum",
      params: PARAMS,
      market: market20(),
      holdoutDays: 5,
    })
    expect(result.family).toBe("momentum")
    expect(mockPrisma.strategyCompetitionSeat.findFirst).not.toHaveBeenCalled()

    await expect(
      runLockedHoldoutCheck({
        candidateId: CANDIDATE_ID,
        family: "momentum",
        params: PARAMS,
        market: [risingCoin("BTC", 2)],
        holdoutDays: 5,
      }),
    ).rejects.toMatchObject({ status: 503 })
  })
})
