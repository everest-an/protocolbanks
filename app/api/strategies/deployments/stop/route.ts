import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { withAuth } from "@/lib/middleware/api-auth"
import { endDeployment } from "@/lib/strategies/deployments"

export const dynamic = "force-dynamic"

const bodySchema = z.object({ id: z.string().uuid() })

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
      { error: "Invalid stop request", issues: parsed.error.flatten() },
      { status: 400 },
    )
  }

  const ended = await endDeployment(address, parsed.data.id)
  if (!ended) {
    return NextResponse.json({ error: "Active deployment not found" }, { status: 404 })
  }
  return NextResponse.json({ ok: true })
})
