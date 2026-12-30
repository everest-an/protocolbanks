import { createHash } from "node:crypto"

const WRITE_LIMIT_PER_MINUTE = 60
const READ_LIMIT_PER_MINUTE = 240
const WINDOW_MS = 60_000
const buckets = new Map<string, { count: number; resetAt: number }>()

function keyFor(owner: string, write: boolean): string {
  const digest = createHash("sha256").update(`tradefi:${owner}`).digest("hex").slice(0, 24)
  return `tradefi:rl:${write ? "w" : "r"}:${digest}`
}

/**
 * Per-user rate limit for TradeFi routes. Uses Redis when configured (shared
 * across serverless instances), otherwise falls back to an in-memory bucket.
 * Fails open only when the Redis operation itself errors, never on limits.
 */
export async function allowTradefiRequest(owner: string, write: boolean): Promise<boolean> {
  const limit = write ? WRITE_LIMIT_PER_MINUTE : READ_LIMIT_PER_MINUTE
  const key = keyFor(owner, write)
  if (process.env.REDIS_URL) {
    try {
      const { getOptionalRedis } = await import("@/lib/redis")
      const redis = await getOptionalRedis()
      if (redis) {
        const count = await redis.incr(key)
        if (count === 1) await redis.expire(key, 60)
        return count <= limit
      }
    } catch {
      // Fall through to the local bucket if Redis is unavailable.
    }
  }
  const now = Date.now()
  const existing = buckets.get(key)
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS })
    if (buckets.size > 10_000) {
      for (const [entryKey, entry] of buckets) {
        if (entry.resetAt <= now) buckets.delete(entryKey)
      }
    }
    return true
  }
  existing.count += 1
  return existing.count <= limit
}
