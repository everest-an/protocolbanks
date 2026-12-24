import { NextResponse } from "next/server"
import { withAuth } from "@/lib/middleware/api-auth"
import { isAdminAddress } from "@/lib/security/admin-auth"
import { getValidationV2Summary, runValidationV2 } from "@/lib/strategies/validation-v2"

export const dynamic = "force-dynamic"
export const maxDuration = 60

export const GET = withAuth(async () => {
  return NextResponse.json(await getValidationV2Summary(), {
    headers: { "Cache-Control": "no-store" },
  })
})

export const POST = withAuth(async (_request, address: string) => {
  if (!isAdminAddress(address)) {
    return NextResponse.json({ error: "Admin wallet required" }, { status: 403 })
  }
  if (process.env.STRATEGY_VALIDATION_ENABLED === "false") {
    return NextResponse.json({ error: "Validation is disabled by the operator." }, { status: 403 })
  }

  try {
    const result = await runValidationV2()
    return NextResponse.json(result, { status: 201 })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Validation failed" },
      { status: 503 },
    )
  }
})
