import { NextResponse } from "next/server"
import { withAuth } from "@/lib/middleware/api-auth"
import { isAdminAddress } from "@/lib/security/admin-auth"
import { runExact1hValidation } from "@/lib/strategies/validation-1h"

export const dynamic = "force-dynamic"
export const maxDuration = 60

export const POST = withAuth(async (_request, address: string) => {
  if (!isAdminAddress(address)) {
    return NextResponse.json({ error: "Admin wallet required" }, { status: 403 })
  }
  if (process.env.STRATEGY_VALIDATION_ENABLED === "false") {
    return NextResponse.json({ error: "Validation is disabled by the operator." }, { status: 403 })
  }

  try {
    const result = await runExact1hValidation()
    return NextResponse.json(result, { status: 201 })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "1h validation failed" },
      { status: 503 },
    )
  }
})
