import { NextResponse } from "next/server"
import { getPublicStrategyProfile } from "@/lib/strategies/profile"

export const dynamic = "force-dynamic"
export const maxDuration = 30

/**
 * GET /api/strategies/public/[slug]?window=30d
 *
 * Public read-only profile for a public/unlisted strategy definition. Private
 * or archived definitions return 404. Wallet addresses are never returned.
 */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const url = new URL(request.url)
  try {
    const profile = await getPublicStrategyProfile(slug, {
      window: url.searchParams.get("window"),
    })
    if (!profile) {
      return NextResponse.json({ error: "Strategy not found" }, { status: 404 })
    }
    return NextResponse.json(profile, { headers: { "Cache-Control": "no-store" } })
  } catch (error) {
    console.error("[strategies/public] failed:", error)
    return NextResponse.json(
      { error: "Could not load strategy profile" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    )
  }
}
