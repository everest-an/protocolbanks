jest.mock("@/lib/prisma", () => ({
  prisma: {
    strategyCandidate: { findUnique: jest.fn() },
    strategyCompetitionSeat: { findFirst: jest.fn() },
    strategyEvaluation: { findFirst: jest.fn() },
    tradingAccount: { findUnique: jest.fn() },
    strategyDeployment: { findFirst: jest.fn(), create: jest.fn() },
  },
}))
jest.mock("@/lib/trading/agent", () => ({ invalidateAgentForWallet: jest.fn() }))
jest.mock("@/lib/strategies/deployments", () => ({ getActiveDeployment: jest.fn() }))

import { prisma } from "@/lib/prisma"
import { invalidateAgentForWallet } from "@/lib/trading/agent"
import { getActiveDeployment } from "@/lib/strategies/deployments"
import {
  createLivePilotDeployment,
  LivePilotError,
  previewLivePilot,
} from "@/lib/strategies/live-pilot"

const mockPrisma = prisma as unknown as {
  strategyCandidate: { findUnique: jest.Mock }
  strategyCompetitionSeat: { findFirst: jest.Mock }
  strategyEvaluation: { findFirst: jest.Mock }
  tradingAccount: { findUnique: jest.Mock }
  strategyDeployment: { findFirst: jest.Mock; create: jest.Mock }
}
const mockGetActiveDeployment = getActiveDeployment as jest.Mock
const mockInvalidateAgentForWallet = invalidateAgentForWallet as jest.Mock

const WALLET = "0x1111111111111111111111111111111111111111"
const CANDIDATE_ID = "11111111-1111-4111-8111-111111111111"

function candidate(overrides: Record<string, unknown> = {}) {
  return {
    id: CANDIDATE_ID,
    name: "Competition · rules-momentum",
    status: "paper",
    strategy_type: "logic",
    runtime_supported: true,
    validation_status: "provisional",
    ...overrides,
  }
}

function seat(overrides: Record<string, unknown> = {}) {
  return {
    params: { lookback: 24, entry: 0.8, exit: 0.2, takeProfitPct: 0.03, stopLossPct: 0.02 },
    family: "momentum",
    promotion_status: "none",
    status: "active",
    name: "rules-momentum",
    ...overrides,
  }
}

function liveAccount(overrides: Record<string, unknown> = {}) {
  return {
    status: "live",
    agent_approved: true,
    state_json: { positions: [] },
    ...overrides,
  }
}

beforeEach(() => {
  jest.clearAllMocks()
  mockPrisma.strategyCandidate.findUnique.mockResolvedValue(candidate())
  mockPrisma.strategyCompetitionSeat.findFirst.mockResolvedValue(seat())
  mockPrisma.strategyEvaluation.findFirst.mockResolvedValue(null)
  mockPrisma.tradingAccount.findUnique.mockResolvedValue(liveAccount())
  mockPrisma.strategyDeployment.findFirst.mockResolvedValue(null)
  mockPrisma.strategyDeployment.create.mockResolvedValue({ id: "dep-1" })
  mockGetActiveDeployment.mockResolvedValue({ id: "dep-1", stage: "live", status: "active" })
})

describe("live pilot requires validation (no paper-gate waiver)", () => {
  it("previews a provisional candidate as validated", async () => {
    const preview = await previewLivePilot(WALLET, CANDIDATE_ID)
    expect(preview.fundedVia).toBe("validated")
    expect(preview.validationStatus).toBe("provisional")
    expect(preview.accountLive).toBe(true)
    expect(preview.openPositions).toBe(0)
    expect(preview.maxBudgetUsd).toBe(10)
  })

  it("rejects a screened + promoted paper seat that is not provisional/validated", async () => {
    mockPrisma.strategyCandidate.findUnique.mockResolvedValue(
      candidate({ status: "screened", validation_status: "unvalidated" }),
    )
    mockPrisma.strategyCompetitionSeat.findFirst.mockResolvedValue(
      seat({ promotion_status: "promoted", status: "active" }),
    )
    await expect(previewLivePilot(WALLET, CANDIDATE_ID)).rejects.toMatchObject({
      name: "LivePilotError",
      message: expect.stringMatching(/provisional or validated/),
    })
  })

  it("rejects a failed validation status", async () => {
    mockPrisma.strategyCandidate.findUnique.mockResolvedValue(
      candidate({ validation_status: "failed" }),
    )
    await expect(previewLivePilot(WALLET, CANDIDATE_ID)).rejects.toBeInstanceOf(LivePilotError)
  })

  it("rejects candidates without a runtime-supported logic family", async () => {
    mockPrisma.strategyCandidate.findUnique.mockResolvedValue(candidate({ runtime_supported: false }))
    await expect(previewLivePilot(WALLET, CANDIDATE_ID)).rejects.toMatchObject({
      message: expect.stringMatching(/runtime is not supported/),
    })
  })

  it("refuses to create a live pilot for a paper-gate waiver candidate", async () => {
    mockPrisma.strategyCandidate.findUnique.mockResolvedValue(
      candidate({ status: "screened", validation_status: "unvalidated" }),
    )
    mockPrisma.strategyCompetitionSeat.findFirst.mockResolvedValue(
      seat({ promotion_status: "promoted", status: "active" }),
    )
    await expect(
      createLivePilotDeployment({
        walletAddress: WALLET,
        candidateId: CANDIDATE_ID,
        budgetUsd: 10,
        confirmRisk: true,
      }),
    ).rejects.toMatchObject({ message: expect.stringMatching(/provisional or validated/) })
    expect(mockPrisma.strategyDeployment.create).not.toHaveBeenCalled()
  })

  it("still requires explicit confirmRisk and enforces the budget cap", async () => {
    await expect(
      createLivePilotDeployment({
        walletAddress: WALLET,
        candidateId: CANDIDATE_ID,
        budgetUsd: 10,
        confirmRisk: false,
      }),
    ).rejects.toMatchObject({ message: expect.stringMatching(/confirmRisk/) })

    await expect(
      createLivePilotDeployment({
        walletAddress: WALLET,
        candidateId: CANDIDATE_ID,
        budgetUsd: 25,
        confirmRisk: true,
      }),
    ).rejects.toMatchObject({ message: expect.stringMatching(/capped at \$10/) })
  })

  it("creates a validated live pilot deployment", async () => {
    const view = await createLivePilotDeployment({
      walletAddress: WALLET,
      candidateId: CANDIDATE_ID,
      budgetUsd: 10,
      confirmRisk: true,
      operatorNote: "manual review",
    })
    expect(view.id).toBe("dep-1")
    expect(mockPrisma.strategyDeployment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          stage: "live",
          status: "active",
          budget_usd: 10,
          metrics: expect.objectContaining({ fundedVia: "validated" }),
        }),
      }),
    )
    expect(mockInvalidateAgentForWallet).toHaveBeenCalledWith(WALLET)
  })
})
