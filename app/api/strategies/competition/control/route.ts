import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { withAuth } from "@/lib/middleware/api-auth"
import {
  getCompetitionLeaderboard,
  setCompetitionSeatPaused,
} from "@/lib/strategies/competition"

export const dynamic = "force-dynamic"
export const maxDuration = 30

const schema = z.object({
  seatId: z.string().min(1).max(80),
  action: z.enum(["pause", "resume"]),
})

export const POST = withAuth(async (request: NextRequest, address) => {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "seatId and action are required" }, { status: 400 })
  }

  const owner = address.toLowerCase()
  const seat = await prisma.strategyCompetitionSeat.findFirst({
    where: { id: parsed.data.seatId, owner_address: owner },
    select: { name: true },
  })
  if (!seat) {
    return NextResponse.json({ error: "Competition seat not found" }, { status: 404 })
  }

  try {
    await setCompetitionSeatPaused(owner, seat.name, parsed.data.action === "pause")
    return NextResponse.json(await getCompetitionLeaderboard(owner))
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not update seat" },
      { status: 400 },
    )
  }
})
