import { Pool } from "pg"

// Production DATABASE_URL points at Prisma Accelerate (prisma+postgres://),
// which node-postgres cannot use. TradeFi needs a direct Postgres connection:
// prefer a dedicated TRADEFI_DATABASE_URL, then the direct migration URL from
// Prisma, and only then DATABASE_URL when it is already a postgres:// URL.
const POSTGRES_URL = /^postgres(ql)?:\/\//i

export function resolveTradefiDatabaseUrl(
  env: Record<string, string | undefined> = process.env,
): string {
  for (const key of ["TRADEFI_DATABASE_URL", "DIRECT_DATABASE_URL", "DATABASE_URL"]) {
    const raw = env[key]?.trim()
    if (raw && POSTGRES_URL.test(raw)) return raw
  }
  throw new Error("DATABASE_UNAVAILABLE")
}

type GlobalWithTradefiPools = typeof globalThis & {
  __tradefiPools?: Map<string, Pool>
}

export function getTradefiPool(name: string): Pool {
  const g = globalThis as GlobalWithTradefiPools
  const pools = (g.__tradefiPools ??= new Map<string, Pool>())
  let pool = pools.get(name)
  if (!pool) {
    pool = new Pool({ connectionString: resolveTradefiDatabaseUrl(), max: 5 })
    pools.set(name, pool)
  }
  return pool
}

/** Test helper: drop cached pools so env changes take effect. */
export async function resetTradefiPoolsForTests(): Promise<void> {
  const g = globalThis as GlobalWithTradefiPools
  const pools = g.__tradefiPools
  if (!pools) return
  g.__tradefiPools = undefined
  await Promise.allSettled([...pools.values()].map((pool) => pool.end()))
}
