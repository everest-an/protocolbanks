import { NextResponse, type NextRequest } from "next/server"
import { withAuth } from "@/lib/middleware/api-auth"
import { deployDefinitionStrategy } from "@/lib/strategies/deployments"

export const dynamic = "force-dynamic"
export const maxDuration = 30

type Context = { params: Promise<{ id: string }> }

/**
 * POST /api/strategies/definitions/[id]/deploy
 *
 * Deploy one of the caller's active definitions to the existing **paper**
 * runtime (simulated fills, no real orders). Reuses the same StrategyDeployment
 * ledger reset and 15-minute paper cron as candidate deployments.
 */
export async function POST(request: NextRequest, { params }: Context) {
  return withAuth(
    async (_req: NextRequest, address: string) => {
      const { id } = await params
      try {
        const active = await deployDefinitionStrategy(address, id)
        return NextResponse.json({ active }, { status: 201 })
      } catch (error) {
        const message = error instanceof Error ? error.message : "Could not deploy strategy"
        const status = /not found/i.test(message)
          ? 404
          : /live trading/i.test(message)
            ? 409
            : 400
        return NextResponse.json({ error: message }, { status })
      }
    },
    { component: "strategies-definitions-deploy" },
  )(request)
}
