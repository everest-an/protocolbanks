import { NextResponse } from "next/server"
import { listPublicStrategyDirectory } from "@/lib/strategies/profile"

export const dynamic = "force-dynamic"
export const maxDuration = 30

/**
 * GET /api/strategies/public?window=30d&q=&family=&sort=recent&limit=48
 *
 * Public directory of active public owner strategy definitions. Private and
 * unlisted definitions are never listed; wallet addresses are never returned.
 * sort: recent | performance | forks | name
 */
export async function GET(request: Request) {
  const url = new URL(request.url)
  try {
    const directory = await listPublicStrategyDirectory({
      window: url.searchParams.get("window"),
      q: url.searchParams.get("q"),
      family: url.searchParams.get("family"),
      sort: url.searchParams.get("sort"),
      limit: url.searchParams.get("limit"),
    })
    return NextResponse.json(directory, { headers: { "Cache-Control": "no-store" } })
  } catch (error) {
    console.error("[strategies/public] directory failed:", error)
    return NextResponse.json(
      { error: "Could not load the strategy directory" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    )
  }
}
