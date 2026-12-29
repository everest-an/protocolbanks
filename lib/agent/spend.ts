import type { Prisma } from "@prisma/client"

/**
 * Atomic daily-spend ledger for agent API keys.
 *
 * A request reserves its notional under a Postgres transaction-scoped advisory
 * lock keyed by wallet + UTC day, so concurrent requests cannot both pass the
 * daily-cap check and overspend. A reservation is a usageEvent row named
 * `agent_op_reserved`; it is converted into `agent_op` on success or deleted
 * on failure. Expired reservations are ignored, so a crashed process cannot
 * lock a wallet out forever.
 */
export const AGENT_SPEND_EVENT = "agent_op"
export const AGENT_SPEND_RESERVED_EVENT = "agent_op_reserved"
const RESERVATION_TTL_MS = 10 * 60 * 1000

function todayStartUtc(): Date {
  const since = new Date()
  since.setUTCHours(0, 0, 0, 0)
  return since
}

function reservationExpired(props: Record<string, unknown>, now: number): boolean {
  if (typeof props.expiresAt !== "string") return false
  const expiresAt = Date.parse(props.expiresAt)
  return Number.isFinite(expiresAt) && expiresAt <= now
}

export async function sumTodayAgentSpend(wallet: string): Promise<number> {
  const { prisma } = await import("@/lib/prisma")
  const rows = await prisma.usageEvent.findMany({
    where: {
      wallet: wallet.toLowerCase(),
      name: { in: [AGENT_SPEND_EVENT, AGENT_SPEND_RESERVED_EVENT] },
      created_at: { gte: todayStartUtc() },
    },
    select: { name: true, props: true },
  })
  const now = Date.now()
  return rows.reduce((sum, row) => {
    const props = (row.props ?? {}) as Record<string, unknown>
    if (row.name === AGENT_SPEND_RESERVED_EVENT && reservationExpired(props, now)) return sum
    return sum + Number(props.notionalUsd ?? 0)
  }, 0)
}

export type ReserveAgentSpendResult =
  | { ok: true; reservationId: string }
  | { ok: false; reason: string; spentUsd: number; dailyCapUsd: number }

export async function reserveAgentSpend(input: {
  wallet: string
  amountUsd: number
  dailyCapUsd: number
}): Promise<ReserveAgentSpendResult> {
  const wallet = input.wallet.toLowerCase()
  const dayKey = todayStartUtc().toISOString().slice(0, 10)
  const lockKey = `agent-spend:${wallet}:${dayKey}`
  const { scopedTransaction } = await import("@/lib/prisma")

  return scopedTransaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey})::bigint)::text`
    const rows = await tx.usageEvent.findMany({
      where: {
        wallet,
        name: { in: [AGENT_SPEND_EVENT, AGENT_SPEND_RESERVED_EVENT] },
        created_at: { gte: todayStartUtc() },
      },
      select: { name: true, props: true },
    })
    const now = Date.now()
    let spent = 0
    for (const row of rows) {
      const props = (row.props ?? {}) as Record<string, unknown>
      if (row.name === AGENT_SPEND_RESERVED_EVENT && reservationExpired(props, now)) continue
      spent += Number(props.notionalUsd ?? 0)
    }
    if (spent + input.amountUsd > input.dailyCapUsd + 1e-9) {
      return {
        ok: false as const,
        reason: `daily cap reached: $${spent.toFixed(2)} spent, $${input.dailyCapUsd} allowed`,
        spentUsd: spent,
        dailyCapUsd: input.dailyCapUsd,
      }
    }
    const reservation = await tx.usageEvent.create({
      data: {
        name: AGENT_SPEND_RESERVED_EVENT,
        wallet,
        props: {
          notionalUsd: input.amountUsd,
          expiresAt: new Date(now + RESERVATION_TTL_MS).toISOString(),
        } as Prisma.InputJsonValue,
      },
      select: { id: true },
    })
    return { ok: true as const, reservationId: reservation.id }
  })
}

export async function commitAgentSpend(
  reservationId: string,
  input: { notionalUsd: number; props?: Record<string, unknown> },
): Promise<void> {
  const { prisma } = await import("@/lib/prisma")
  const existing = await prisma.usageEvent.findUnique({
    where: { id: reservationId },
    select: { props: true },
  })
  if (!existing) return
  const old = (existing.props ?? {}) as Record<string, unknown>
  const merged: Record<string, unknown> = { ...old, ...(input.props ?? {}), notionalUsd: input.notionalUsd }
  delete merged.expiresAt
  await prisma.usageEvent.update({
    where: { id: reservationId },
    data: {
      name: AGENT_SPEND_EVENT,
      props: merged as Prisma.InputJsonValue,
    },
  })
}

export async function releaseAgentSpend(reservationId: string): Promise<void> {
  const { prisma } = await import("@/lib/prisma")
  await prisma.usageEvent.delete({ where: { id: reservationId } }).catch(() => {})
}
