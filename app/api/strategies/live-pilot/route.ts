import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { withAuth } from "@/lib/middleware/api-auth"
import { isAdminAddress } from "@/lib/security/admin-auth"
import {
  createLivePilotDeployment,
  LivePilotError,
  previewLivePilot,
} from "@/lib/strategies/live-pilot"

export const dynamic = "force-dynamic"
export const maxDuration = 30

const bodySchema = z.object({
  candidateId: z.string().uuid(),
  budgetUsd: z.number().positive().max(25),
  confirmRisk: z.literal(true),
  operatorNote: z.string().max(300).optional(),
})

export const GET = withAuth(async (request: NextRequest, address: string) => {
  const candidateId = new URL(request.url).searchParams.get("candidateId")
  if (!candidateId || !z.string().uuid().safeParse(candidateId).success) {
    return NextResponse.json({ error: "candidateId query parameter is required" }, { status: 400 })
  }
  try {
    return NextResponse.json(await previewLivePilot(address, candidateId), {
      headers: { "Cache-Control": "no-store" },
    })
  } catch (error) {
    if (error instanceof LivePilotError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    return NextResponse.json({ error: "Could not preview live pilot" }, { status: 500 })
  }
})

export const POST = withAuth(async (request: NextRequest, address: string) => {
  if (!isAdminAddress(address)) {
    return NextResponse.json({ error: "Admin wallet required for live pilot" }, { status: 403 })
  }
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }
  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "candidateId, budgetUsd, and explicit confirmRisk=true are required" },
      { status: 400 },
    )
  }
  try {
    const active = await createLivePilotDeployment({
      walletAddress: address,
      candidateId: parsed.data.candidateId,
      budgetUsd: parsed.data.budgetUsd,
      confirmRisk: parsed.data.confirmRisk,
      operatorNote: parsed.data.operatorNote,
    })
    return NextResponse.json({ active }, { status: 201 })
  } catch (error) {
    if (error instanceof LivePilotError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    return NextResponse.json({ error: "Could not create live pilot" }, { status: 500 })
  }
})
