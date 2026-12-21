import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { withAuth } from "@/lib/middleware/api-auth"
import { isAdminAddress } from "@/lib/security/admin-auth"
import { loadRegimeConfig, saveRegimeConfig } from "@/lib/strategies/regimes"

export const dynamic = "force-dynamic"

const schema = z.object({
  trendThresholdPct: z.number().min(0.5).max(20).optional(),
  volThresholdPct: z.number().min(20).max(180).optional(),
  dispersionThresholdPct: z.number().min(0.5).max(20).optional(),
})

export const GET = withAuth(async () => {
  return NextResponse.json(await loadRegimeConfig(), {
    headers: { "Cache-Control": "no-store" },
  })
})

export const PUT = withAuth(async (request: NextRequest, address: string) => {
  if (!isAdminAddress(address)) {
    return NextResponse.json({ error: "Admin wallet required" }, { status: 403 })
  }
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid regime config", issues: parsed.error.flatten() },
      { status: 400 },
    )
  }
  const config = await saveRegimeConfig(parsed.data)
  return NextResponse.json(config)
})
