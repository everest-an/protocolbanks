import { NextResponse, type NextRequest } from "next/server"
import { withAuth } from "@/lib/middleware/api-auth"
import { forkStrategyDefinition } from "@/lib/strategies/definitions"
import { definitionErrorResponse } from "@/lib/strategies/definition-http"

export const dynamic = "force-dynamic"
export const maxDuration = 30

type Context = { params: Promise<{ id: string }> }

/**
 * POST /api/strategies/definitions/[id]/fork — copy a public strategy into the
 * caller's workspace as a private definition. Never deploys or places orders.
 */
export async function POST(request: NextRequest, { params }: Context) {
  return withAuth(
    async (_req: NextRequest, address: string) => {
      const { id } = await params
      try {
        const fork = await forkStrategyDefinition(id, address)
        return NextResponse.json({ fork }, { status: 201 })
      } catch (error) {
        return definitionErrorResponse(error, "Could not fork strategy")
      }
    },
    { component: "strategies-definitions-fork" },
  )(request)
}
