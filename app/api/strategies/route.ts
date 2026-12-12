import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { withAuth } from "@/lib/middleware/api-auth"
import { getStrategyCatalog } from "@/lib/strategies/catalog"
import { submitStrategy } from "@/lib/strategies/intake"

export const dynamic = "force-dynamic"
export const maxDuration = 30

const submitSchema = z.object({
  url: z.string().trim().url().max(500),
  name: z.string().trim().max(160).optional(),
  notes: z.string().trim().max(1000).optional(),
  strategyType: z.enum(["code", "logic"]).optional(),
})

export const GET = withAuth(async (request: NextRequest) => {
  const params = new URL(request.url).searchParams
  const catalog = await getStrategyCatalog({
    status: params.get("status") ?? undefined,
    q: params.get("q") ?? undefined,
    limit: Number.parseInt(params.get("limit") || "50", 10),
  })
  return NextResponse.json(catalog, { headers: { "Cache-Control": "no-store" } })
})

export const POST = withAuth(async (request: NextRequest, address: string) => {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const parsed = submitSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid strategy submission", issues: parsed.error.flatten() },
      { status: 400 },
    )
  }

  try {
    const result = await submitStrategy(address, parsed.data)
    return NextResponse.json(result, { status: result.duplicate ? 200 : 201 })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not submit strategy" },
      { status: 400 },
    )
  }
})
