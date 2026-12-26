import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { withAuth } from "@/lib/middleware/api-auth"
import { isAdminAddress } from "@/lib/security/admin-auth"
import { HoldoutError, runLockedHoldoutCheck } from "@/lib/strategies/holdout"
import type { StrategyFamily, StrategyParams } from "@/lib/strategies/backtest"

export const dynamic = "force-dynamic"
export const maxDuration = 60

const bodySchema = z.object({
  candidateId: z.string().uuid(),
  family: z.string().min(1).max(60).optional(),
  params: z.record(z.string(), z.unknown()).optional(),
})

export const POST = withAuth(async (request: NextRequest, address: string) => {
  if (!isAdminAddress(address)) {
    return NextResponse.json(
      { error: "Admin wallet required for holdout evaluation" },
      { status: 403 },
    )
  }
  if (process.env.STRATEGY_VALIDATION_ENABLED === "false") {
    return NextResponse.json({ error: "Validation is disabled by the operator." }, { status: 403 })
  }
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }
  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "candidateId (uuid) is required" }, { status: 400 })
  }
  try {
    const result = await runLockedHoldoutCheck({
      candidateId: parsed.data.candidateId,
      family: parsed.data.family as StrategyFamily | undefined,
      params: parsed.data.params as StrategyParams | undefined,
    })
    return NextResponse.json(result, { status: 201 })
  } catch (error) {
    if (error instanceof HoldoutError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Holdout evaluation failed" },
      { status: 503 },
    )
  }
})
