import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { withAuth } from "@/lib/middleware/api-auth"
import {
  createStrategyDefinition,
  listOwnStrategyDefinitions,
} from "@/lib/strategies/definitions"
import { definitionErrorResponse } from "@/lib/strategies/definition-http"

export const dynamic = "force-dynamic"
export const maxDuration = 30

const createSchema = z.object({
  name: z.string().trim().min(2).max(80),
  summary: z.string().trim().max(300).optional(),
  thesis: z.string().trim().max(1200).optional(),
  family: z.enum(["momentum", "mean_reversion", "funding_carry"]),
  params: z.record(z.string(), z.unknown()),
  tags: z.array(z.string().trim().min(1).max(24)).max(8).optional(),
  visibility: z.enum(["private", "unlisted", "public"]).optional(),
})

/** GET /api/strategies/definitions — list the caller's own definitions. */
export const GET = withAuth(
  async (_request: NextRequest, address: string) => {
    try {
      const definitions = await listOwnStrategyDefinitions(address)
      return NextResponse.json({ definitions }, { headers: { "Cache-Control": "no-store" } })
    } catch (error) {
      return definitionErrorResponse(error, "Could not load strategy definitions")
    }
  },
  { component: "strategies-definitions" },
)

/** POST /api/strategies/definitions — create a private-by-default definition. */
export const POST = withAuth(
  async (request: NextRequest, address: string) => {
    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
    }
    const parsed = createSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid strategy definition", issues: parsed.error.flatten() },
        { status: 400 },
      )
    }
    if (JSON.stringify(parsed.data.params).length > 4000) {
      return NextResponse.json({ error: "params payload is too large" }, { status: 400 })
    }
    try {
      const definition = await createStrategyDefinition(address, parsed.data)
      return NextResponse.json({ definition }, { status: 201 })
    } catch (error) {
      return definitionErrorResponse(error, "Could not create strategy definition")
    }
  },
  { component: "strategies-definitions" },
)
