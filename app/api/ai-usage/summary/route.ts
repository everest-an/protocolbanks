import { NextResponse, type NextRequest } from "next/server"
import { withAuth } from "@/lib/middleware/api-auth"
import { buildAiSpendSummary } from "@/lib/ai-usage/summary"

export const dynamic = "force-dynamic"

export const GET = withAuth(async (request: NextRequest, address: string) => {
  const daysParam = new URL(request.url).searchParams.get("days")
  const days = Number.parseInt(daysParam || "30", 10)
  const summary = await buildAiSpendSummary(address, Number.isFinite(days) ? days : 30)
  return NextResponse.json(summary, { headers: { "Cache-Control": "no-store" } })
})
