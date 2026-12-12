// rls:system — cron route: no wallet request context. Reads public GitHub
// metadata and writes the platform-wide strategy catalog.
import { NextResponse, type NextRequest } from "next/server"
import { verifyCronAuth } from "@/lib/cron-auth"
import { discoverGitHubStrategies } from "@/lib/strategies/discovery"

export const dynamic = "force-dynamic"
export const maxDuration = 60

export async function GET(request: NextRequest) {
  const authError = verifyCronAuth(request)
  if (authError) return authError

  const startedAt = Date.now()
  try {
    const result = await discoverGitHubStrategies()
    return NextResponse.json({
      ok: true,
      ...result,
      tookMs: Date.now() - startedAt,
    })
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "Discovery failed",
        tookMs: Date.now() - startedAt,
      },
      { status: 500 },
    )
  }
}
