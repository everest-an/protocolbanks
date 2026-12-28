import { NextResponse } from "next/server"
import { getStrategyLeaderboard, parseLeaderboardQuery } from "@/lib/strategies/leaderboard"

export const dynamic = "force-dynamic"
export const maxDuration = 60

/**
 * GET /api/strategies/leaderboard?window=30d&sort=score&limit=50
 *
 * Public, read-only leaderboard over platform competition seats. Metrics are
 * computed server-side by lib/strategies/performance.ts; wallet addresses are
 * never returned. Use /api/strategies/leaderboard/export for CSV/PDF.
 */
export async function GET(request: Request) {
  const url = new URL(request.url)
  const query = parseLeaderboardQuery({
    window: url.searchParams.get("window"),
    sort: url.searchParams.get("sort"),
    limit: url.searchParams.get("limit"),
  })
  try {
    const leaderboard = await getStrategyLeaderboard(query)
    return NextResponse.json(leaderboard, { headers: { "Cache-Control": "no-store" } })
  } catch (error) {
    console.error("[strategies/leaderboard] failed:", error)
    return NextResponse.json(
      { error: "Could not load strategy leaderboard" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    )
  }
}
