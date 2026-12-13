import { NextResponse, type NextRequest } from "next/server"
import { withAuth } from "@/lib/middleware/api-auth"
import {
  getTrackedTraderProfiles,
  normalizeTraderAddress,
} from "@/lib/strategies/trader-watch"

export const dynamic = "force-dynamic"
export const maxDuration = 60

export const GET = withAuth(async (request: NextRequest) => {
  const address = new URL(request.url).searchParams.get("address")
  if (address && !normalizeTraderAddress(address)) {
    return NextResponse.json({ error: "Enter a valid 0x address" }, { status: 400 })
  }

  const traders = await getTrackedTraderProfiles(address ? [address] : undefined)
  return NextResponse.json(
    {
      traders,
      disclaimer:
        "Public Hyperliquid addresses only. Style is inferred from recent fills; it is not the trader's actual strategy and is not copy-trading advice.",
    },
    { headers: { "Cache-Control": "no-store" } },
  )
})
