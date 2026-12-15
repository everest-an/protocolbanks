import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { withAuth } from "@/lib/middleware/api-auth"
import {
  getCompetitionLeaderboard,
  promoteCompetitionSeat,
} from "@/lib/strategies/competition"

export const dynamic = "force-dynamic"
export const maxDuration = 30

const schema = z.object({ seatId: z.string().min(1).max(80) })

export const POST = withAuth(async (request: NextRequest, address) => {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "seatId is required" }, { status: 400 })
  }
  try {
    await promoteCompetitionSeat(parsed.data.seatId, address)
    return NextResponse.json(await getCompetitionLeaderboard(address))
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not promote seat" },
      { status: 400 },
    )
  }
})
