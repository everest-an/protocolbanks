import { GET, POST } from "@/app/api/acquiring/payment-links/track/route"
import { prisma } from "@/lib/prisma"

jest.mock("@/lib/prisma", () => ({
  prisma: {
    paymentLink: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    paymentLinkEvent: {
      create: jest.fn(),
      findMany: jest.fn(),
    },
  },
}))

const prismaMock = prisma as unknown as {
  paymentLink: { findUnique: jest.Mock; update: jest.Mock }
  paymentLinkEvent: { create: jest.Mock; findMany: jest.Mock }
}

function makeRequest(method: string, url: string, body?: Record<string, unknown>) {
  return new Request(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  })
}

describe("/api/acquiring/payment-links/track", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    prismaMock.paymentLink.findUnique.mockResolvedValue({
      link_id: "PL-TEST",
      signature: "sig-test",
      total_payments: 0,
      total_amount: 0,
      total_views: 0,
      created_at: new Date("2026-12-31T00:00:00Z"),
    })
    prismaMock.paymentLink.update.mockResolvedValue({})
    prismaMock.paymentLinkEvent.create.mockResolvedValue({})
    prismaMock.paymentLinkEvent.findMany.mockResolvedValue([])
  })

  it("GET analytics requires the signed-link capability", async () => {
    const denied = await GET(
      makeRequest("GET", "http://localhost/api/acquiring/payment-links/track?linkId=PL-TEST") as never
    )
    expect(denied.status).toBe(403)
    expect(prismaMock.paymentLinkEvent.findMany).not.toHaveBeenCalled()

    const allowed = await GET(
      makeRequest(
        "GET",
        "http://localhost/api/acquiring/payment-links/track?linkId=PL-TEST&sig=sig-test"
      ) as never
    )
    expect(allowed.status).toBe(200)
    expect(prismaMock.paymentLinkEvent.findMany).toHaveBeenCalled()
  })

  it("POST payment records an unverified report without changing trusted counters", async () => {
    const response = await POST(
      makeRequest("POST", "http://localhost/api/acquiring/payment-links/track", {
        linkId: "PL-TEST",
        event: "payment",
        txHash: `0x${"a".repeat(64)}`,
        amount: "25",
        payer: "0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb2",
      }) as never
    )
    expect(response.status).toBe(200)
    expect(prismaMock.paymentLink.update).not.toHaveBeenCalled()
    expect(prismaMock.paymentLinkEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ event_type: "payment_reported", amount: 25 }),
      })
    )
  })

  it("POST payment rejects an invalid transaction hash or amount", async () => {
    const badHash = await POST(
      makeRequest("POST", "http://localhost/api/acquiring/payment-links/track", {
        linkId: "PL-TEST",
        event: "payment",
        txHash: "not-a-tx",
        amount: "25",
      }) as never
    )
    expect(badHash.status).toBe(400)
    expect(prismaMock.paymentLinkEvent.create).not.toHaveBeenCalled()

    const badAmount = await POST(
      makeRequest("POST", "http://localhost/api/acquiring/payment-links/track", {
        linkId: "PL-TEST",
        event: "payment",
        txHash: `0x${"b".repeat(64)}`,
        amount: "0",
      }) as never
    )
    expect(badAmount.status).toBe(400)
    expect(prismaMock.paymentLinkEvent.create).not.toHaveBeenCalled()
  })

  it("POST unknown link returns 404", async () => {
    prismaMock.paymentLink.findUnique.mockResolvedValueOnce(null)
    const response = await POST(
      makeRequest("POST", "http://localhost/api/acquiring/payment-links/track", {
        linkId: "PL-MISSING",
        event: "view",
      }) as never
    )
    expect(response.status).toBe(404)
  })
})
