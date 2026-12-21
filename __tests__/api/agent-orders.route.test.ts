/**
 * The partner order endpoint: the risk envelope is the agent's, and the route
 * only validates the request, meters the fee and reports the guard's refusal.
 */
jest.mock("@/lib/middleware/api-key-auth", () => ({ withAPIKeyAuth: (handler: unknown) => handler }))
jest.mock("@/lib/trading/agent", () => ({ resolveAgentForWallet: jest.fn() }))
jest.mock("@/lib/agent/spend", () => ({
  sumTodayAgentSpend: jest.fn().mockResolvedValue(0),
  reserveAgentSpend: jest.fn(),
  commitAgentSpend: jest.fn(),
  releaseAgentSpend: jest.fn(),
}))
jest.mock("@/lib/prisma", () => ({
  prisma: { usageEvent: { findMany: jest.fn().mockResolvedValue([]) } },
}))

import { POST } from "@/app/api/v1/agent/orders/route"
import { resolveAgentForWallet } from "@/lib/trading/agent"
import { commitAgentSpend, releaseAgentSpend, reserveAgentSpend } from "@/lib/agent/spend"

const WALLET = "0x1111111111111111111111111111111111111111"
const resolveMock = resolveAgentForWallet as jest.Mock
const reserveMock = reserveAgentSpend as jest.Mock
const commitMock = commitAgentSpend as jest.Mock
const releaseMock = releaseAgentSpend as jest.Mock

function req(body: unknown, owner: string | null = WALLET) {
  const request = new Request("https://protocolbanks.test/api/v1/agent/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }) as Request & { ownerAddress?: string }
  if (owner) request.ownerAddress = owner
  return request
}

function fakeAgent(result: unknown) {
  return { executeManualOrder: jest.fn().mockResolvedValue(result), isLive: () => true }
}

describe("POST /api/v1/agent/orders", () => {
  beforeEach(() => {
    jest.clearAllMocks()
    reserveMock.mockResolvedValue({ ok: true, reservationId: "res-1" })
    commitMock.mockResolvedValue(undefined)
    releaseMock.mockResolvedValue(undefined)
    resolveMock.mockResolvedValue(fakeAgent({ ok: true, avgPx: 100, size: 1.5, notional: 150 }))
  })

  it("refuses a key with no owner address", async () => {
    const res = await POST(req({ coin: "BTC", side: "long", sizeUsd: 50 }, null) as never)
    expect(res.status).toBe(403)
    expect(resolveMock).not.toHaveBeenCalled()
  })

  it("validates the request body", async () => {
    expect((await POST(req({ coin: "", side: "long", sizeUsd: 50 }) as never)).status).toBe(400)
    expect((await POST(req({ coin: "BTC", side: "sideways", sizeUsd: 50 }) as never)).status).toBe(400)
    expect((await POST(req({ coin: "BTC", side: "long", sizeUsd: -5 }) as never)).status).toBe(400)
  })

  it("returns the fill, meters the fee, and lets the agent clamp the size", async () => {
    const agent = fakeAgent({ ok: true, avgPx: 100, size: 1.5, notional: 150 })
    resolveMock.mockResolvedValue(agent)

    const res = await POST(req({ coin: "btc", side: "long", sizeUsd: 50 }) as never)
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.fill).toMatchObject({ coin: "BTC", side: "long", avgPx: 100 })
    expect(body.fee).toBeCloseTo(0.12, 4)
    expect(agent.executeManualOrder).toHaveBeenCalledWith(expect.objectContaining({ coin: "BTC", sizeUsd: 50 }))
    expect(commitMock).toHaveBeenCalledWith(
      "res-1",
      expect.objectContaining({
        notionalUsd: 150,
        props: expect.objectContaining({ op: "trade", coin: "BTC", side: "long" }),
      }),
    )
  })

  it("refuses a per-call overshoot from the key's policy before touching the agent", async () => {
    const res = await POST(req({ coin: "BTC", side: "long", sizeUsd: 5_000 }) as never)
    const body = await res.json()

    expect(res.status).toBe(403)
    expect(body.error).toMatch(/per-call cap/)
    expect(resolveMock).not.toHaveBeenCalled()
    expect(reserveMock).not.toHaveBeenCalled()
    expect(commitMock).not.toHaveBeenCalled()
  })

  it("refuses atomically when the daily cap is exhausted", async () => {
    reserveMock.mockResolvedValue({
      ok: false,
      reason: "daily cap reached: $180.00 spent, $200 allowed",
      spentUsd: 180,
      dailyCapUsd: 200,
    })
    const res = await POST(req({ coin: "BTC", side: "long", sizeUsd: 50 }) as never)
    const body = await res.json()

    expect(res.status).toBe(403)
    expect(body.error).toMatch(/daily cap reached/)
    expect(resolveMock).not.toHaveBeenCalled()
    expect(commitMock).not.toHaveBeenCalled()
  })

  it("surfaces a risk-guard refusal as 409 and releases the reservation", async () => {
    resolveMock.mockResolvedValue(fakeAgent({ ok: false, reason: "max positions reached (3)" }))
    const res = await POST(req({ coin: "BTC", side: "short", sizeUsd: 50 }) as never)
    const body = await res.json()

    expect(res.status).toBe(409)
    expect(body.error).toMatch(/max positions/)
    expect(releaseMock).toHaveBeenCalledWith("res-1")
    expect(commitMock).not.toHaveBeenCalled()
  })
})
