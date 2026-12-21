import { NextResponse } from "next/server"
import { withAuth } from "@/lib/middleware/api-auth"
import { isAdminAddress } from "@/lib/security/admin-auth"
import { getTournamentLeaderboard, runStrategyTournament } from "@/lib/strategies/tournament"

export const dynamic = "force-dynamic"
export const maxDuration = 60

export const GET = withAuth(async () => {
  const leaderboard = await getTournamentLeaderboard()
  return NextResponse.json(leaderboard, { headers: { "Cache-Control": "no-store" } })
})

export const POST = withAuth(async (_request, address: string) => {
  if (!isAdminAddress(address)) {
    return NextResponse.json({ error: "Admin wallet required" }, { status: 403 })
  }
  if (process.env.STRATEGY_TOURNAMENT_ENABLED === "false") {
    return NextResponse.json({ error: "Tournament is disabled by the operator." }, { status: 403 })
  }

  try {
    const result = await runStrategyTournament(90)
    const leaderboard = await getTournamentLeaderboard()
    return NextResponse.json({ ...result, leaderboard }, { status: 201 })
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Tournament failed",
      },
      { status: 503 },
    )
  }
})
