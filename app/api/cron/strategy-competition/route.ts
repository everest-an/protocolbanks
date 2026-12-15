// rls:system — cron route: no wallet request context. Seeds the paper-only
// model competition seats if they do not exist yet.
import { NextResponse, type NextRequest } from "next/server"
import { verifyCronAuth } from "@/lib/cron-auth"
import {
  ensureCompetitionSeats,
  getCompetitionLeaderboard,
} from "@/lib/strategies/competition"

export const dynamic = "force-dynamic"
export const maxDuration = 60

export async function GET(request: NextRequest) {
  const authError = verifyCronAuth(request)
  if (authError) return authError

  try {
    const created = await ensureCompetitionSeats()
    const board = await getCompetitionLeaderboard()
    return NextResponse.json({
      ok: true,
      created,
      seats: board.seats.length,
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
