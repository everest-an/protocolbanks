jest.mock("@/lib/prisma", () => ({
  prisma: {
    strategyCompetitionSeat: { findMany: jest.fn(), update: jest.fn() },
    strategyDeployment: { updateMany: jest.fn() },
  },
}))
jest.mock("@/lib/agent/openrouter", () => ({
  callOpenRouter: jest.fn(),
  callDeepSeek: jest.fn(),
}))
jest.mock("@/lib/trading/agent", () => ({ invalidateAgentForWallet: jest.fn() }))

import { prisma } from "@/lib/prisma"
import { callOpenRouter } from "@/lib/agent/openrouter"
import { invalidateAgentForWallet } from "@/lib/trading/agent"
import { REPROPOSAL_DAYS, reproposeStaleSeats } from "@/lib/strategies/competition"

const mockPrisma = prisma as unknown as {
  strategyCompetitionSeat: { findMany: jest.Mock; update: jest.Mock }
  strategyDeployment: { updateMany: jest.Mock }
}
const mockedCall = callOpenRouter as jest.Mock
const mockInvalidate = invalidateAgentForWallet as jest.Mock

const NOW = Date.UTC(2026, 11, 26, 5, 5)
const WALLET = "0x" + "a".repeat(40)

function staleSeat(overrides: Record<string, unknown> = {}) {
  return {
    id: "seat-1",
    name: "nemotron-super",
    provider: "openrouter",
    wallet_address: WALLET,
    deployment_id: "dep-1",
    status: "active",
    promotion_status: "none",
    last_proposed_at: new Date(NOW - (REPROPOSAL_DAYS + 1) * 86_400_000),
    ...overrides,
  }
}

beforeEach(() => {
  jest.clearAllMocks()
  mockPrisma.strategyCompetitionSeat.findMany.mockResolvedValue([staleSeat()])
  mockPrisma.strategyCompetitionSeat.update.mockResolvedValue({ id: "seat-1" })
  mockPrisma.strategyDeployment.updateMany.mockResolvedValue({ count: 1 })
  mockedCall.mockResolvedValue({
    content: JSON.stringify({
      family: "mean_reversion",
      lookback: 12,
      entry: 1.2,
      exit: 0.3,
      takeProfitPct: 0.02,
      stopLossPct: 0.02,
      rationale: "fade stretched moves",
      hypothesis: "range-bound regime keeps reverting",
      confidence: 0.6,
    }),
  })
})

describe("weekly re-proposal of stale LLM seats", () => {
  it("asks only active, unpromoted, non-rule seats older than the cadence", async () => {
    await reproposeStaleSeats("platform", NOW)
    expect(mockPrisma.strategyCompetitionSeat.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          owner_address: "platform",
          status: "active",
          promotion_status: "none",
          provider: { not: "rules" },
          last_proposed_at: { lte: new Date(NOW - REPROPOSAL_DAYS * 86_400_000) },
        }),
      }),
    )
  })

  it("updates the seat, its paper deployment, the hypothesis/confidence and invalidates the cached agent", async () => {
    const updated = await reproposeStaleSeats("platform", NOW)
    expect(updated).toBe(1)
    expect(mockPrisma.strategyCompetitionSeat.update).toHaveBeenCalledWith({
      where: { id: "seat-1" },
      data: expect.objectContaining({
        family: "mean_reversion",
        proposal_source: "llm",
        last_error: null,
        last_proposed_at: new Date(NOW),
        params: expect.objectContaining({
          label: "nemotron-super · mean_reversion",
          hypothesis: "range-bound regime keeps reverting",
          confidence: 0.6,
        }),
      }),
    })
    expect(mockPrisma.strategyDeployment.updateMany).toHaveBeenCalledWith({
      where: { id: "dep-1" },
      data: expect.objectContaining({ family: "mean_reversion" }),
    })
    expect(mockInvalidate).toHaveBeenCalledWith(WALLET)
  })

  it("keeps the old params and records last_error when the model is unavailable", async () => {
    mockedCall.mockRejectedValue(new Error("rate limited"))
    const updated = await reproposeStaleSeats("platform", NOW)
    expect(updated).toBe(0)
    expect(mockPrisma.strategyCompetitionSeat.update).toHaveBeenCalledWith({
      where: { id: "seat-1" },
      data: {
        last_proposed_at: new Date(NOW),
        last_error: "rate limited",
      },
    })
    expect(mockPrisma.strategyDeployment.updateMany).not.toHaveBeenCalled()
    expect(mockInvalidate).not.toHaveBeenCalled()
  })

  it("skips seats that are not part of the default competition", async () => {
    mockPrisma.strategyCompetitionSeat.findMany.mockResolvedValue([
      staleSeat({ id: "seat-x", name: "custom-seat" }),
    ])
    const updated = await reproposeStaleSeats("platform", NOW)
    expect(updated).toBe(0)
    expect(mockPrisma.strategyCompetitionSeat.update).not.toHaveBeenCalled()
    expect(mockedCall).not.toHaveBeenCalled()
  })
})
