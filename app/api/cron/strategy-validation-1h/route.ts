// rls:system — cron route: no wallet request context. Runs the exact-1h
// validation against Gate's recent 10,000 points.
import { NextResponse, type NextRequest } from "next/server"
import { verifyCronAuth } from "@/lib/cron-auth"
import { runExact1hValidation } from "@/lib/strategies/validation-1h"

export const dynamic = "force-dynamic"
export const maxDuration = 60

export async function GET(request: NextRequest) {
  const authError = verifyCronAuth(request)
  if (authError) return authError

  const startedAt = Date.now()
  try {
    const result = await runExact1hValidation()
    return NextResponse.json({ ok: true, ...result, tookMs: Date.now() - startedAt })
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "1h validation failed",
        tookMs: Date.now() - startedAt,
      },
      { status: 500 },
    )
  }
}
