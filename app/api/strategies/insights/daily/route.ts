import { NextResponse } from "next/server"
import { getStrategyLabDaily } from "@/lib/strategies/insights"

export const dynamic = "force-dynamic"
export const maxDuration = 30

/**
 * GET /api/strategies/insights/daily?window=30d
 *
 * Public, read-only daily brief: curated public Hyperliquid whale snapshots +
 * platform paper strategy competition, with deterministic insights, social copy
 * and methodology. Wallet addresses are truncated; no private data is exposed.
 */
export async function GET(request: Request) {
  const url = new URL(request.url)
  try {
    const daily = await getStrategyLabDaily({ window: url.searchParams.get("window") })
    return NextResponse.json(daily, { headers: { "Cache-Control": "no-store" } })
  } catch (error) {
    console.error("[strategies/insights/daily] failed:", error)
    return NextResponse.json(
      { error: "Could not load Strategy Lab Daily" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    )
  }
}
