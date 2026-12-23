import { hashTerms, orderView } from "@/lib/agent/commerce"

describe("agent commerce terms", () => {
  it("hashes the same object regardless of key order", () => {
    const a = hashTerms({ amount: 0.25, scope: "transcribe", terms: { deadline: "2026-01-01", refund: "full" } })
    const b = hashTerms({ terms: { refund: "full", deadline: "2026-01-01" }, scope: "transcribe", amount: 0.25 })
    expect(a).toBe(b)
    expect(a).toMatch(/^[a-f0-9]{64}$/)
  })

  it("changes when the scope or amount changes", () => {
    const base = { amount: 0.25, scope: "transcribe" }
    expect(hashTerms(base)).not.toBe(hashTerms({ ...base, amount: 0.26 }))
    expect(hashTerms(base)).not.toBe(hashTerms({ ...base, scope: "translate" }))
  })
})

describe("agent commerce order view delivery proof status", () => {
  const now = new Date("2026-12-24T00:00:00.000Z")
  const row = {
    id: "order_1",
    quote_id: "quote_1",
    service_id: "service_1",
    buyer_address: "0xbuyer",
    seller_address: "0xseller",
    amount_usd: 1,
    token: "USDC",
    chain: "base",
    scope: "test",
    terms_hash: "a".repeat(64),
    status: "delivered",
    payment_id: null,
    delivery_hash: `sha256:${"b".repeat(64)}`,
    delivery_uri: null,
    delivery_signature: null,
    delivery_receipt: null,
    dispute_reason: null,
    refund_tx_hash: null,
    created_at: now,
    accepted_at: now,
    delivered_at: now,
    paid_at: null,
    completed_at: null,
    updated_at: now,
  }

  it("marks a hash-only delivery as self_reported", () => {
    const view = orderView(row)
    expect(view.deliveryProofStatus).toBe("self_reported")
    expect(view.deliveryReceipt).toBeNull()
  })

  it("marks an attached verified receipt and exposes the receipt snapshot", () => {
    const receipt = {
      format: "aer1",
      provider: "zambo",
      id: "00000000-0000-4000-8000-000000000010",
      outputHash: row.delivery_hash,
      url: "https://zambo.dev/run/00000000-0000-4000-8000-000000000010",
      verification: { integrity: "verified", source: "zambo_hosted", commitmentMatches: true },
    }
    const view = orderView({ ...row, delivery_receipt: receipt })
    expect(view.deliveryProofStatus).toBe("verified_receipt")
    expect(view.deliveryReceipt).toEqual(receipt)
  })
})
