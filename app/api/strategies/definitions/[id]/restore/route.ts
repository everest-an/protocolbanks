import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { withAuth } from "@/lib/middleware/api-auth"
import { restoreStrategyDefinitionRevision } from "@/lib/strategies/definitions"
import { definitionErrorResponse } from "@/lib/strategies/definition-http"

export const dynamic = "force-dynamic"
export const maxDuration = 30

const bodySchema = z.object({
  version: z.number().int().positive(),
})

type Context = { params: Promise<{ id: string }> }

/**
 * POST /api/strategies/definitions/[id]/restore — owner-only. Restores an
 * earlier revision as a new version; revision history stays append-only.
 */
export async function POST(request: NextRequest, { params }: Context) {
  return withAuth(
    async (req: NextRequest, address: string) => {
      const { id } = await params
      let body: unknown
      try {
        body = await req.json()
      } catch {
        return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
      }
      const parsed = bodySchema.safeParse(body)
      if (!parsed.success) {
        return NextResponse.json(
          { error: "version must be a positive integer", issues: parsed.error.flatten() },
          { status: 400 },
        )
      }
      try {
        const definition = await restoreStrategyDefinitionRevision(id, address, parsed.data.version)
        return NextResponse.json({ definition })
      } catch (error) {
        return definitionErrorResponse(error, "Could not restore strategy revision")
      }
    },
    { component: "strategies-definitions-restore" },
  )(request)
}
