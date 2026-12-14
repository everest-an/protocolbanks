import { NextResponse } from "next/server"
import { withAuth } from "@/lib/middleware/api-auth"
import { suggestRegimeConfig } from "@/lib/strategies/regime-ai"

export const dynamic = "force-dynamic"
export const maxDuration = 60

export const POST = withAuth(async () => {
  try {
    const suggestion = await suggestRegimeConfig()
    return NextResponse.json(suggestion)
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "AI suggestion failed" },
      { status: 503 },
    )
  }
})
