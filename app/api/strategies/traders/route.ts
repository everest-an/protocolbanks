import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { withAuth } from "@/lib/middleware/api-auth"
import {
  addTrackedTrader,
  ensureTrackedTraders,
  getTrackedTraderProfiles,
  getTraderHistory,
  normalizeTraderAddress,
} from "@/lib/strategies/trader-watch"

export const dynamic = "force-dynamic"
export const maxDuration = 60

const bodySchema = z.object({
  address: z.string().trim().max(64),
  label: z.string().trim().max(80).optional(),
  note: z.string().trim().max(200).optional(),
})

export const GET = withAuth(async (request: NextRequest) => {
  const address = new URL(request.url).searchParams.get("address")
  if (address && !normalizeTraderAddress(address)) {
    return NextResponse.json({ error: "Enter a valid 0x address" }, { status: 400 })
  }

  await ensureTrackedTraders()
  const traders = await getTrackedTraderProfiles(address ? [address] : undefined)
  const withHistory = await Promise.all(
    traders.map(async (trader) => ({
      ...trader,
      history: await getTraderHistory(trader.address, 30),
    })),
  )

  return NextResponse.json(
    {
      traders: withHistory,
      disclaimer:
        "Public Hyperliquid addresses only. Style is inferred from recent fills; it is not the trader's actual strategy and is not copy-trading advice.",
    },
    { headers: { "Cache-Control": "no-store" } },
  )
})

export const POST = withAuth(async (request: NextRequest) => {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid trader", issues: parsed.error.flatten() },
      { status: 400 },
    )
  }

  try {
    const trader = await addTrackedTrader(
      parsed.data.address,
      parsed.data.label,
      parsed.data.note,
    )
    return NextResponse.json(
      { trader, history: await getTraderHistory(trader.address, 30) },
      { status: 201 },
    )
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not add trader" },
      { status: 400 },
    )
  }
})
