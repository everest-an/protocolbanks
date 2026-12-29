import { NextResponse } from "next/server"
import { CommerceError, getReputation } from "@/lib/agent/commerce"

export const dynamic = "force-dynamic"

async function handler(request: Request) {
  try {
    const address = new URL(request.url).searchParams.get("address")
    if (!address) return NextResponse.json({ error: "address is required" }, { status: 400 })
    return NextResponse.json({ ok: true, reputation: await getReputation(address) })
  } catch (error) {
    if (error instanceof CommerceError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    console.error("[commerce/reputation] failed:", error)
    return NextResponse.json({ error: "reputation request failed" }, { status: 500 })
  }
}

export async function GET(request: Request) {
  return handler(request)
}
