import { PATCH } from "@/app/api/acquiring/orders/[orderNo]/route"
import { prisma } from "@/lib/prisma"
import { verifySession } from "@/lib/auth/session"
import { verifyJwt } from "@/lib/auth/jwt"

jest.mock("@/lib/prisma", () => ({
  prisma: {
    acquiringOrder: { findUnique: jest.fn(), update: jest.fn() },
    merchant: { findFirst: jest.fn() },
  },
}))

jest.mock("@/lib/auth/session", () => ({ verifySession: jest.fn() }))
jest.mock("@/lib/auth/jwt", () => ({ verifyJwt: jest.fn() }))
jest.mock("@/lib/logger/structured-logger", () => ({
  logger: { logSecurityEvent: jest.fn(), info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}))

const WALLET = "0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb2"
const orderMock = prisma.acquiringOrder as unknown as { findUnique: jest.Mock; update: jest.Mock }
const merchantMock = prisma.merchant as unknown as { findFirst: jest.Mock }
const verifySessionMock = verifySession as jest.Mock
const verifyJwtMock = verifyJwt as jest.Mock

function makeRequest(body: Record<string, unknown>) {
  return new Request("http://localhost/api/acquiring/orders/ORDER-1", {
    method: "PATCH",
    headers: {
      "content-type": "application/json",
      "x-wallet-address": WALLET,
      authorization: "Bearer test-token",
    },
    body: JSON.stringify(body),
  })
}

const context = { params: Promise.resolve({ orderNo: "ORDER-1" }) }

describe("/api/acquiring/orders/[orderNo] PATCH", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    verifyJwtMock.mockResolvedValue({ sub: WALLET })
    verifySessionMock.mockResolvedValue({ userId: "user-1", walletAddress: WALLET })
    orderMock.findUnique.mockResolvedValue({
      id: "row-1",
      order_no: "ORDER-1",
      merchant_id: "merchant-1",
      status: "pending",
    })
    merchantMock.findFirst.mockResolvedValue({ id: "merchant-1" })
    orderMock.update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      order_no: "ORDER-1",
      ...data,
    }))
  })

  it("rejects a caller that does not own the order's merchant", async () => {
    merchantMock.findFirst.mockResolvedValueOnce(null)
    const response = await PATCH(makeRequest({ status: "cancelled" }) as never, context as never)
    expect(response.status).toBe(403)
    expect(orderMock.update).not.toHaveBeenCalled()
  })

  it("rejects self-attested paid status even for the owner", async () => {
    const response = await PATCH(
      makeRequest({ status: "paid", tx_hash: `0x${"a".repeat(64)}` }) as never,
      context as never
    )
    expect(response.status).toBe(409)
    expect(orderMock.update).not.toHaveBeenCalled()
  })

  it("allows the owner to cancel or expire an order", async () => {
    const response = await PATCH(makeRequest({ status: "cancelled" }) as never, context as never)
    expect(response.status).toBe(200)
    expect(orderMock.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { order_no: "ORDER-1" },
        data: expect.objectContaining({ status: "cancelled" }),
      })
    )
  })
})
