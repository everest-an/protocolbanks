import { GET as exportInvoice } from "@/app/api/invoice/export/route"
import { PATCH as updateInvoice } from "@/app/api/invoice/route"
import { prisma } from "@/lib/prisma"

jest.mock("@/lib/prisma", () => ({
  prisma: {
    invoice: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    payment: { findFirst: jest.fn() },
  },
}))

jest.mock("@/lib/logger/structured-logger", () => ({
  logger: { logSecurityEvent: jest.fn(), info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}))

const WALLET = "0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb2"
const invoiceMock = prisma.invoice as unknown as { findUnique: jest.Mock; update: jest.Mock }
let token = ""

beforeAll(async () => {
  process.env.AI_JWT_SECRET = "test-jwt-secret"
  const { signJwt } = await import("@/lib/auth/jwt")
  token = (await signJwt(WALLET)).token
})

beforeEach(() => {
  invoiceMock.findUnique.mockResolvedValue({
    invoice_id: "INV-1",
    recipient_address: WALLET,
    amount: 10,
    token: "USDC",
    status: "pending",
    signature: "sig-test",
    created_at: new Date("2026-12-30T00:00:00Z"),
    expires_at: new Date("2026-12-31T00:00:00Z"),
  })
  invoiceMock.update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
    invoice_id: "INV-1",
    ...data,
  }))
})

describe("invoice security", () => {
  it("rejects PATCH without the signed-link signature", async () => {
    const request = new Request("http://localhost/api/invoice", {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        "x-wallet-address": WALLET,
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ invoiceId: "INV-1", status: "paid" }),
    })
    const response = await updateInvoice(request as never)
    expect(response.status).toBe(403)
    expect(invoiceMock.update).not.toHaveBeenCalled()
  })

  it("allows PATCH with the signed-link signature", async () => {
    const request = new Request("http://localhost/api/invoice", {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        "x-wallet-address": WALLET,
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        invoiceId: "INV-1",
        status: "paid",
        signature: "sig-test",
        txHash: `0x${"a".repeat(64)}`,
      }),
    })
    const response = await updateInvoice(request as never)
    expect(response.status).toBe(200)
    expect(invoiceMock.update).toHaveBeenCalled()
  })

  it("escapes stored HTML in the printable invoice export", async () => {
    invoiceMock.findUnique.mockResolvedValueOnce({
      invoice_id: "INV-1",
      recipient_address: WALLET,
      amount: 10,
      token: "USDC",
      status: "pending",
      signature: "sig-test",
      merchant_name: "<script>alert(1)</script>",
      description: "<img src=x onerror=alert(2)>",
      metadata: { customerName: "<b>Bob</b>", customerEmail: "bob@example.com" },
      created_at: new Date("2026-12-30T00:00:00Z"),
      expires_at: new Date("2026-12-31T00:00:00Z"),
    })
    const request = new Request("http://localhost/api/invoice/export?id=INV-1&sig=sig-test")
    const response = await exportInvoice(request as never)
    const html = await response.text()
    expect(response.status).toBe(200)
    expect(html).not.toContain("<script>alert(1)</script>")
    expect(html).not.toContain("<img src=x onerror=alert(2)>")
    expect(html).not.toContain("<b>Bob</b>")
    expect(html).toContain("&lt;script&gt;")
    expect(html).toContain("&lt;img src=x")
  })

  it("rejects the printable export without the invoice signature", async () => {
    const request = new Request("http://localhost/api/invoice/export?id=INV-1&sig=wrong")
    const response = await exportInvoice(request as never)
    expect(response.status).toBe(403)
  })
})
