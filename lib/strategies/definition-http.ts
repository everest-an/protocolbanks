import { NextResponse } from "next/server"
import { StrategyDefinitionError } from "./definitions"

/** Map StrategyDefinitionError to a JSON HTTP response; log unexpected errors. */
export function definitionErrorResponse(error: unknown, fallback: string): NextResponse {
  if (error instanceof StrategyDefinitionError) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: error.status, headers: { "Cache-Control": "no-store" } },
    )
  }
  console.error(`[strategies/definitions] ${fallback}:`, error)
  return NextResponse.json({ error: fallback }, { status: 500 })
}
