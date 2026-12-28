import { NextResponse, type NextRequest } from "next/server"
import { withAuth } from "@/lib/middleware/api-auth"
import { listStrategyDefinitionRevisions } from "@/lib/strategies/definitions"
import { definitionErrorResponse } from "@/lib/strategies/definition-http"

export const dynamic = "force-dynamic"
export const maxDuration = 30

type Context = { params: Promise<{ id: string }> }

/** GET /api/strategies/definitions/[id]/revisions — owner-only revision history. */
export async function GET(request: NextRequest, { params }: Context) {
  return withAuth(
    async (_req: NextRequest, address: string) => {
      const { id } = await params
      try {
        const revisions = await listStrategyDefinitionRevisions(id, address)
        return NextResponse.json({ revisions }, { headers: { "Cache-Control": "no-store" } })
      } catch (error) {
        return definitionErrorResponse(error, "Could not load strategy revisions")
      }
    },
    { component: "strategies-definitions-revisions" },
  )(request)
}
