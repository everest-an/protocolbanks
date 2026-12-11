import type { EventInput } from "@/lib/analytics/events"
import { prisma } from "@/lib/prisma"

/**
 * Server-only analytics sink.
 *
 * Keep this separate from `events.ts`: the client imports `track` from
 * `events.ts`, and a Prisma import in that module pulls `pg`/`net` into the
 * browser bundle. Only route handlers and server-side stores may import this.
 */
export async function recordEvent(input: EventInput): Promise<void> {
  try {
    await prisma.usageEvent.create({
      data: {
        name: input.name,
        wallet: input.wallet ? input.wallet.toLowerCase() : null,
        anon_id: input.anonId ? String(input.anonId).slice(0, 64) : null,
        path: input.path ? String(input.path).slice(0, 200) : null,
        props: (input.props ?? {}) as object,
      },
    })
  } catch (e) {
    console.warn("[events] skipped:", e)
  }
}
