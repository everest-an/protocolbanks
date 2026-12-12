// rls:system — cron route: no wallet request context. Runs the safe strategy
// tournament and writes platform-wide evaluation rows.
import { NextResponse, type NextRequest } from "next/server"
import { verifyCronAuth } from "@/lib/cron-auth"
import { runStrategyTournament } from "@/lib/strategies/tournament"

export const dynamic = "force-dynamic"
export const maxDuration = 60

export async function GET(request: NextRequest) {
  const authError = verifyCronAuth(request)
  if (authError) return authError

  const startedAt = Date.now()
  try {
    const result = await runStrategyTournament(90)
    return NextResponse.json({ ok: true, ...result, tookMs: Date.now() - startedAt })
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "Tournament failed",
        tookMs: Date.now() - startedAt,
      },
      { status: 500 },
    )
  }
}
