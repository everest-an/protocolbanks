import { allowTradefiRequest } from "@/lib/server/tradefi/rate-limit"

describe("tradeFi per-user rate limit fallback", () => {
  const previous = process.env.REDIS_URL
  beforeAll(() => {
    delete process.env.REDIS_URL
  })
  afterAll(() => {
    if (previous === undefined) delete process.env.REDIS_URL
    else process.env.REDIS_URL = previous
  })

  it("allows up to the write limit and rejects the next write for that user", async () => {
    const owner = `rl-write-${Date.now()}`
    for (let i = 0; i < 60; i += 1) {
      await expect(allowTradefiRequest(owner, true)).resolves.toBe(true)
    }
    await expect(allowTradefiRequest(owner, true)).resolves.toBe(false)
    await expect(allowTradefiRequest(`${owner}-other`, true)).resolves.toBe(true)
  })

  it("uses a separate, higher read budget", async () => {
    const owner = `rl-read-${Date.now()}`
    await expect(allowTradefiRequest(owner, true)).resolves.toBe(true)
    for (let i = 0; i < 240; i += 1) {
      await expect(allowTradefiRequest(owner, false)).resolves.toBe(true)
    }
    await expect(allowTradefiRequest(owner, false)).resolves.toBe(false)
  })
})
