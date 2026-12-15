// rls:system — cron route: no wallet request context. Seeds the platform demo
// seats if missing and repairs existing per-owner paper competition seats.
import { NextResponse, type NextRequest } from "next/server"
import { verifyCronAuth } from "@/lib/cron-auth"
import {
  ensureAllCompetitionSeats,
  getCompetitionLeaderboard,
} from "@/lib/strategies/competition"

export const dynamic = "force-dynamic"
export const maxDuration = 60

export async function GET(request: NextRequest) {
  const authError = verifyCronAuth(request)
  if (authError) return authError

  try {
    const created = await ensureAllCompetitionSeats()
    const board = await getCompetitionLeaderboard("platform")
    return NextResponse.json({
      ok: true,
      created,
      platformSeats: board.seats.length,
      generatedAt: board.generatedAt,
    })
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "Competition seed failed",
      },
      { status: 500 },
    )
  }
}
