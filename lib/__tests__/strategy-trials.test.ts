const mockPrisma = {
  strategyTrial: {
    createMany: jest.fn(),
    count: jest.fn(),
  },
}

jest.mock("@/lib/prisma", () => ({ prisma: mockPrisma }))

import {
  countRegisteredTrials,
  effectiveTrialCount,
  normalizeTrialParams,
  registerTrials,
  trialFingerprint,
  type StrategyTrialInput,
} from "@/lib/strategies/trials"

function trial(overrides: Partial<StrategyTrialInput> = {}): StrategyTrialInput {
  return {
    protocol: "v2-walkforward-gate-2h",
    family: "momentum",
    variantLabel: "Momentum 24h · entry 0.8",
    params: { lookback: 24, entry: 0.8, exit: 0.2, fundingWeight: 0 },
    dataset: "gate.io:BTC/ETH/SOL:2h:730d",
    windowStart: "2026-01-01T00:00:00.000Z",
    windowEnd: "2027-07-01T00:00:00.000Z",
    runId: "run-1",
    ...overrides,
  }
}

beforeEach(() => {
  jest.clearAllMocks()
})

describe("trial fingerprint", () => {
  it("ignores key order and volatile label/rationale params", () => {
    const a = trialFingerprint(
      trial({ params: { lookback: 24, entry: 0.8, exit: 0.2, label: "x", rationale: "y" } }),
    )
    const b = trialFingerprint(trial({ params: { exit: 0.2, entry: 0.8, lookback: 24 } }))
    expect(a).toBe(b)
    expect(a).toMatch(/^[0-9a-f]{32}$/)
  })

  it("rounds float noise so the same variant is one trial", () => {
    const a = trialFingerprint(trial({ params: { entry: 0.8 + 1e-9, lookback: 24 } }))
    const b = trialFingerprint(trial({ params: { entry: 0.8, lookback: 24 } }))
    expect(a).toBe(b)
  })

  it("changes when params, family, protocol, dataset or window change", () => {
    const base = trialFingerprint(trial())
    expect(trialFingerprint(trial({ params: { lookback: 48, entry: 0.8 } }))).not.toBe(base)
    expect(trialFingerprint(trial({ family: "trend" }))).not.toBe(base)
    expect(trialFingerprint(trial({ protocol: "v2-exact-1h-gate" }))).not.toBe(base)
    expect(trialFingerprint(trial({ dataset: "gate.io:BTC/ETH/SOL:1h:400d" }))).not.toBe(base)
    expect(trialFingerprint(trial({ windowEnd: "2027-08-01T00:00:00.000Z" }))).not.toBe(base)
  })
})

describe("trial registry writes and counts", () => {
  it("normalizes params: sorted keys, no volatile fields, rounded numbers", () => {
    expect(normalizeTrialParams({ entry: 0.123456789, label: "x", lookback: 24 })).toEqual({
      entry: 0.123457,
      lookback: 24,
    })
  })

  it("registers trials in one batch with skipDuplicates and returns the inserted count", async () => {
    mockPrisma.strategyTrial.createMany.mockResolvedValue({ count: 2 })
    const inserted = await registerTrials([
      trial(),
      trial({ variantLabel: "Momentum 48h · entry 0.5", params: { lookback: 48, entry: 0.5 } }),
    ])
    expect(inserted).toBe(2)
    expect(mockPrisma.strategyTrial.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skipDuplicates: true,
        data: expect.arrayContaining([
          expect.objectContaining({
            protocol: "v2-walkforward-gate-2h",
            family: "momentum",
            variant_label: "Momentum 24h · entry 0.8",
            dataset: "gate.io:BTC/ETH/SOL:2h:730d",
            run_id: "run-1",
          }),
        ]),
      }),
    )
  })

  it("never blocks a validation run when the registry is unavailable", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {})
    mockPrisma.strategyTrial.createMany.mockRejectedValue(new Error("db down"))
    await expect(registerTrials([trial()])).resolves.toBe(0)
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it("counts registered trials per protocol/family and fails soft to null", async () => {
    mockPrisma.strategyTrial.count.mockResolvedValue(57)
    await expect(countRegisteredTrials("v2-walkforward-gate-2h", "momentum")).resolves.toBe(57)
    expect(mockPrisma.strategyTrial.count).toHaveBeenCalledWith({
      where: { protocol: "v2-walkforward-gate-2h", family: "momentum" },
    })

    mockPrisma.strategyTrial.count.mockRejectedValue(new Error("db down"))
    await expect(countRegisteredTrials("v2-walkforward-gate-2h")).resolves.toBeNull()
  })

  it("uses the larger of the in-run variant count and the registry count", () => {
    expect(effectiveTrialCount(51, null)).toBe(51)
    expect(effectiveTrialCount(51, 20)).toBe(51)
    expect(effectiveTrialCount(51, 120)).toBe(120)
    expect(effectiveTrialCount(0, null)).toBe(1)
  })
})
