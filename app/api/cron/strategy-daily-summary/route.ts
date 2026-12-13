// rls:system — cron route: no wallet request context. Sends the operator a
// daily summary of discovery, tournament, validation and deployments.
import { NextResponse, type NextRequest } from "next/server"
import { verifyCronAuth } from "@/lib/cron-auth"
import { sendDailyStrategySummary } from "@/lib/strategies/daily-summary"

export const dynamic = "force-dynamic"
export const maxDuration = 30

export async function GET(request: NextRequest) {
  const authError = verifyCronAuth(request)
  if (authError) return authError

  try {
    const result = await sendDailyStrategySummary()
    return NextResponse.json({ ok: true, sent: result.sent, reason: result.reason })
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Summary failed" },
      { status: 500 },
    )
  }
}
