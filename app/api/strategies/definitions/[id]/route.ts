import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { withAuth } from "@/lib/middleware/api-auth"
import {
  getStrategyDefinition,
  updateStrategyDefinition,
} from "@/lib/strategies/definitions"
import { definitionErrorResponse } from "@/lib/strategies/definition-http"

export const dynamic = "force-dynamic"
export const maxDuration = 30

const patchSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    summary: z.string().trim().max(300).nullable().optional(),
    thesis: z.string().trim().max(1200).nullable().optional(),
    tags: z.array(z.string().trim().min(1).max(24)).max(8).optional(),
    family: z.enum(["momentum", "mean_reversion", "funding_carry"]).optional(),
    params: z.record(z.string(), z.unknown()).optional(),
    visibility: z.enum(["private", "unlisted", "public"]).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: "No fields to update" })

type Context = { params: Promise<{ id: string }> }

/**
 * GET /api/strategies/definitions/[id] — id or slug. Private definitions are
 * only returned to their owner; everyone else gets 404.
 */
export async function GET(request: NextRequest, { params }: Context) {
  return withAuth(
    async (_req: NextRequest, address: string) => {
      const { id } = await params
      try {
        const definition = await getStrategyDefinition(id, address)
        if (!definition) {
          return NextResponse.json({ error: "Strategy definition not found" }, { status: 404 })
        }
        return NextResponse.json({ definition }, { headers: { "Cache-Control": "no-store" } })
      } catch (error) {
        return definitionErrorResponse(error, "Could not load strategy definition")
      }
    },
    { component: "strategies-definitions-get" },
  )(request)
}

/**
 * PATCH /api/strategies/definitions/[id] — owner-only edit. Changing content
 * (name, summary, thesis, tags, family or params) bumps the version and
 * appends a revision; visibility-only edits do not bump the version.
 * Existing deployments keep the version/params snapshot they started with.
 */
export async function PATCH(request: NextRequest, { params }: Context) {
  return withAuth(
    async (req: NextRequest, address: string) => {
      const { id } = await params
      let body: unknown
      try {
        body = await req.json()
      } catch {
        return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
      }
      const parsed = patchSchema.safeParse(body)
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Invalid strategy update", issues: parsed.error.flatten() },
          { status: 400 },
        )
      }
      if (parsed.data.params && JSON.stringify(parsed.data.params).length > 4000) {
        return NextResponse.json({ error: "params payload is too large" }, { status: 400 })
      }
      try {
        const definition = await updateStrategyDefinition(id, address, parsed.data)
        return NextResponse.json({ definition })
      } catch (error) {
        return definitionErrorResponse(error, "Could not update strategy definition")
      }
    },
    { component: "strategies-definitions-update" },
  )(request)
}
