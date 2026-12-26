const mockPrisma = {
  tradeRecord: {
    findFirst: jest.fn(),
    update: jest.fn(),
    create: jest.fn(),
  },
}

jest.mock("@/lib/prisma", () => ({ prisma: mockPrisma }))

import { recordTradeClosed } from "@/lib/trading/db-store"

beforeEach(() => {
  jest.clearAllMocks()
})

describe("recordTradeClosed fee accounting", () => {
  it("stores the round-trip fee once instead of adding the entry fee twice", async () => {
    mockPrisma.tradeRecord.findFirst.mockResolvedValue({ id: "trade-1" })

    await recordTradeClosed("0xAbCdEf0000000000000000000000000000000001", {
      mode: "paper",
      symbol: "BTC",
      side: "long",
      size: 1,
      entryPrice: 100,
      exitPrice: 110,
      pnl: 8,
      fees: 2,
      strategyDeploymentId: "dep-1",
    })

    expect(mockPrisma.tradeRecord.update).toHaveBeenCalledWith({
      where: { id: "trade-1" },
      data: expect.objectContaining({ pnl: 8, fees: 2, status: "closed" }),
    })
  })

  it("writes the closed row with the trip fee when no open row exists", async () => {
    mockPrisma.tradeRecord.findFirst.mockResolvedValue(null)

    await recordTradeClosed("0xAbCdEf0000000000000000000000000000000001", {
      mode: "live",
      symbol: "ETH",
      side: "short",
      size: 2,
      entryPrice: 3000,
      exitPrice: 2900,
      pnl: 190,
      fees: 5,
    })

    expect(mockPrisma.tradeRecord.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ pnl: 190, fees: 5, status: "closed" }),
    })
  })
})
