// rls:system — cron route: no wallet request context. Enumerates active paper
// deployments and ticks each agent; the agent scopes its own ledger writes.
import { NextResponse, type NextRequest } from "next/server"
import { prisma } from "@/lib/prisma"
import { verifyCronAuth } from "@/lib/cron-auth"
import { resolveAgentForWallet } from "@/lib/trading/agent"

export const dynamic = "force-dynamic"
export const maxDuration = 60

const MAX_DEPLOYMENTS_PER_RUN = 10
const TIME_BUDGET_MS = 45_000

export async function GET(request: NextRequest) {
  const authError = verifyCronAuth(request)
  if (authError) return authError

  const startedAt = Date.now()
  const deployments = await prisma.strategyDeployment.findMany({
    where: { status: "active", stage: "paper" },
    select: { wallet_address: true },
    orderBy: { updated_at: "asc" },
    take: MAX_DEPLOYMENTS_PER_RUN,
  })

  const results: Array<{ wallet: string; ok: boolean; error?: string }> = []
  for (const deployment of deployments) {
    const wallet = deployment.wallet_address
    try {
      const agent = await resolveAgentForWallet(wallet)
      const { loadStateFromDb } = await import("@/lib/trading/db-store")
      const dbState = await loadStateFromDb(wallet)
      if (dbState && dbState.mode === "paper") agent.hydrate(dbState)
      await agent.maybeTick()
      results.push({ wallet: `${wallet.slice(0, 10)}…`, ok: true })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      console.error(`[cron/strategy-paper] tick failed for ${wallet.slice(0, 10)}…`, message)
      results.push({ wallet: `${wallet.slice(0, 10)}…`, ok: false, error: message.slice(0, 160) })
    }
    if (Date.now() - startedAt > TIME_BUDGET_MS) break
  }

  return NextResponse.json({
    ok: true,
    deployments: deployments.length,
    ticked: results.filter((result) => result.ok).length,
    failed: results.filter((result) => !result.ok).length,
    results,
    tookMs: Date.now() - startedAt,
  })
}
