import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { withAuth } from "@/lib/middleware/api-auth"
import { normalizeTraderAddress } from "@/lib/strategies/trader-watch"
import { runTraderHypothesisValidation } from "@/lib/strategies/validation-v2"

export const dynamic = "force-dynamic"
export const maxDuration = 60

const bodySchema = z.object({ address: z.string().trim().max(64) })

export const POST = withAuth(async (request: NextRequest) => {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const parsed = bodySchema.safeParse(body)
  if (!parsed.success || !normalizeTraderAddress(parsed.data.address)) {
    return NextResponse.json({ error: "Enter a valid 0x address" }, { status: 400 })
  }

  try {
    const result = await runTraderHypothesisValidation(parsed.data.address)
    return NextResponse.json(result, { status: 201 })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Hypothesis validation failed" },
      { status: 400 },
    )
  }
})
