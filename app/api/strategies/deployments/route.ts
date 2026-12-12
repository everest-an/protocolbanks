import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { withAuth } from "@/lib/middleware/api-auth"
import { deployStrategy, getActiveDeployment } from "@/lib/strategies/deployments"

export const dynamic = "force-dynamic"
export const maxDuration = 30

const bodySchema = z.object({ candidateId: z.string().uuid() })

export const GET = withAuth(async (_request: NextRequest, address: string) => {
  const active = await getActiveDeployment(address)
  return NextResponse.json({ active }, { headers: { "Cache-Control": "no-store" } })
})

export const POST = withAuth(async (request: NextRequest, address: string) => {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid deployment request", issues: parsed.error.flatten() },
      { status: 400 },
    )
  }

  try {
    const active = await deployStrategy(address, parsed.data.candidateId)
    return NextResponse.json({ active }, { status: 201 })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not deploy strategy" },
      { status: 400 },
    )
  }
})
