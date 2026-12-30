import { NextRequest } from "next/server"
import { createRateLimiter } from "@/lib/middleware/rate-limit"
import {
  checkAPIKeyRateLimit,
  withAPIKeyAuth,
  _resetAPIKeyRateLimits,
} from "@/lib/middleware/api-key-auth"
import { APIKeyService } from "@/lib/services/api-key-service"
import { NextResponse } from "next/server"
import { getAuthenticatedAddress } from "@/lib/api-auth"

jest.mock("@/lib/auth/jwt", () => ({
  verifyJwt: jest.fn(),
}))

jest.mock("@/lib/auth/session", () => ({
  verifySession: jest.fn(),
}))

import { verifyJwt } from "@/lib/auth/jwt"
import { verifySession } from "@/lib/auth/session"

const verifyJwtMock = verifyJwt as jest.Mock
const verifySessionMock = verifySession as jest.Mock

describe("API route rate limiter identity", () => {
  it("keys on platform IP headers, not spoofable wallet headers", async () => {
    const limiter = createRateLimiter({ maxRequests: 1, windowMs: 60000 })
    const first = new NextRequest("http://localhost/api/test-rate-limit", {
      headers: {
        "x-real-ip": "198.51.100.7",
        "x-wallet-address": "0x1111111111111111111111111111111111111111",
      },
    })
    const second = new NextRequest("http://localhost/api/test-rate-limit", {
      headers: {
        "x-real-ip": "198.51.100.7",
        "x-wallet-address": "0x2222222222222222222222222222222222222222",
      },
    })

    expect(limiter.check(first).error).toBeNull()
    expect(limiter.check(second).error?.status).toBe(429)
  })
})

describe("per-API-key rate limits", () => {
  beforeEach(() => {
    _resetAPIKeyRateLimits()
  })

  it("enforces minute and day budgets per key", () => {
    const now = Date.UTC(2026, 11, 31, 12, 0, 0)
    const key = { id: "key-1", rate_limit_per_minute: 2, rate_limit_per_day: 3 }

    expect(checkAPIKeyRateLimit(key, now).allowed).toBe(true)
    expect(checkAPIKeyRateLimit(key, now + 1000).allowed).toBe(true)

    const minuteBlocked = checkAPIKeyRateLimit(key, now + 2000)
    expect(minuteBlocked.allowed).toBe(false)
    expect(minuteBlocked.retryAfterSeconds).toBeGreaterThan(0)

    // The next minute still has one request left today.
    expect(checkAPIKeyRateLimit(key, now + 60000).allowed).toBe(true)
    const dayBlocked = checkAPIKeyRateLimit(key, now + 61000)
    expect(dayBlocked.allowed).toBe(false)
    expect(dayBlocked.retryAfterSeconds).toBeGreaterThan(0)
  })

  it("tracks each key independently", () => {
    const now = Date.UTC(2026, 11, 31, 12, 0, 0)
    const a = { id: "key-a", rate_limit_per_minute: 1, rate_limit_per_day: 10 }
    const b = { id: "key-b", rate_limit_per_minute: 1, rate_limit_per_day: 10 }
    expect(checkAPIKeyRateLimit(a, now).allowed).toBe(true)
    expect(checkAPIKeyRateLimit(a, now + 1).allowed).toBe(false)
    expect(checkAPIKeyRateLimit(b, now + 1).allowed).toBe(true)
  })

  it("withAPIKeyAuth returns 429 and skips the handler once the key limit is hit", async () => {
    const key = {
      id: "key-wrapped",
      name: "Wrapped",
      key_hash: "hash",
      key_prefix: "pb_12345678",
      owner_address: "0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb2",
      permissions: ["read"] as ("read" | "write" | "payments" | "webhooks" | "admin")[],
      rate_limit_per_minute: 1,
      rate_limit_per_day: 10,
      usage_count: 0,
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }
    const validateSpy = jest
      .spyOn(APIKeyService.prototype, "validate")
      .mockResolvedValue({ valid: true, key })
    const logSpy = jest.spyOn(APIKeyService.prototype, "logUsage").mockResolvedValue()
    const handler = jest.fn(async () => NextResponse.json({ ok: true }))
    const wrapped = withAPIKeyAuth(handler, { requiredPermissions: ["read"] })
    const make = () =>
      new NextRequest("http://localhost/api/v1/agent/state", {
        headers: { authorization: `Bearer pb_${"a".repeat(64)}` },
      })

    try {
      expect((await wrapped(make())).status).toBe(200)
      expect((await wrapped(make())).status).toBe(429)
      expect(handler).toHaveBeenCalledTimes(1)
    } finally {
      validateSpy.mockRestore()
      logSpy.mockRestore()
    }
  })
})

describe("legacy api-auth helper", () => {
  const request = (url = "http://localhost/api/rango", headers: Record<string, string> = {}) =>
    new NextRequest(url, { headers })

  beforeEach(() => {
    verifyJwtMock.mockReset()
    verifySessionMock.mockReset()
    verifyJwtMock.mockRejectedValue(new Error("invalid"))
    verifySessionMock.mockResolvedValue(null)
  })

  it("does not trust x-wallet-address, x-user-address or ?wallet=", async () => {
    const wallet = "0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb2"
    expect(
      await getAuthenticatedAddress(
        request("http://localhost/api/rango", { "x-wallet-address": wallet })
      )
    ).toBeNull()
    expect(
      await getAuthenticatedAddress(
        request("http://localhost/api/rango", { "x-user-address": wallet })
      )
    ).toBeNull()
    expect(
      await getAuthenticatedAddress(request(`http://localhost/api/rango?wallet=${wallet}`))
    ).toBeNull()
  })

  it("accepts a verified JWT subject or session wallet", async () => {
    const wallet = "0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb2"
    verifyJwtMock.mockResolvedValueOnce({ sub: wallet })
    expect(
      await getAuthenticatedAddress(
        request("http://localhost/api/rango", { authorization: "Bearer valid.jwt" })
      )
    ).toBe(wallet.toLowerCase())

    verifyJwtMock.mockRejectedValueOnce(new Error("invalid"))
    verifySessionMock.mockResolvedValueOnce({ walletAddress: wallet })
    expect(await getAuthenticatedAddress(request())).toBe(wallet.toLowerCase())
  })
})
