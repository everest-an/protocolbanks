// rls:system — cron route: no wallet request context. Runs the walk-forward
// validation and writes platform-wide candidate status.
import { NextResponse, type NextRequest } from "next/server"
import { verifyCronAuth } from "@/lib/cron-auth"
import { runValidationV2 } from "@/lib/strategies/validation-v2"

export const dynamic = "force-dynamic"
export const maxDuration = 60

export async function GET(request: NextRequest) {
  const authError = verifyCronAuth(request)
  if (authError) return authError

  const startedAt = Date.now()
  try {
    const result = await runValidationV2()
    return NextResponse.json({ ok: true, ...result, tookMs: Date.now() - startedAt })
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "Validation failed",
        tookMs: Date.now() - startedAt,
      },
      { status: 500 },
    )
  }
}
