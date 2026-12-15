import { NextResponse } from "next/server"
import { withAuth } from "@/lib/middleware/api-auth"
import {
  ensureCompetitionSeats,
  getCompetitionLeaderboard,
} from "@/lib/strategies/competition"

export const dynamic = "force-dynamic"
export const maxDuration = 60

export const GET = withAuth(async (_request, address) => {
  const board = await getCompetitionLeaderboard(address)
  return NextResponse.json(board, {
    headers: { "Cache-Control": "no-store" },
  })
})

export const POST = withAuth(async (_request, address) => {
  try {
    const created = await ensureCompetitionSeats(address)
    const board = await getCompetitionLeaderboard(address)
    return NextResponse.json({ created, ...board })
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not start the competition",
      },
      { status: 500 },
    )
  }
})
