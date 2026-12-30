// rls:system — this route runs without a wallet-scoped RLS context
// (pre-auth / session-cookie / cron / public endpoint). Database access
// keeps full (superuser) access; identity is enforced here, not by RLS.
/**
 * Payment Link Tracking API
 *
 * Track views, clicks, and payment events for payment links.
 * Events: "view", "click", "payment"
 */

import crypto from "node:crypto"
import { type NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"

function signatureMatches(supplied: unknown, expected: unknown): boolean {
  if (typeof supplied !== "string" || typeof expected !== "string" || !expected) return false
  const a = Buffer.from(supplied, "utf8")
  const b = Buffer.from(expected, "utf8")
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { linkId, event, txHash, amount, payer } = body

    if (typeof linkId !== "string" || !linkId || !["view", "click", "payment"].includes(event)) {
      return NextResponse.json({ error: "linkId and valid event required" }, { status: 400 })
    }

    const ipAddress = request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")
    const userAgent = request.headers.get("user-agent")
    const link = await prisma.paymentLink.findUnique({ where: { link_id: linkId } })
    if (!link) {
      return NextResponse.json({ error: "Payment link not found" }, { status: 404 })
    }

    if (event === "view" || event === "click") {
      // Record view/click event
      try {
        await prisma.paymentLinkEvent.create({
          data: {
            link_id: linkId,
            event_type: event,
            ip_address: ipAddress,
            user_agent: userAgent,
          },
        })
      } catch {
        // Table might not exist yet
      }

      // Increment view count
      try {
        await prisma.paymentLink.update({
          where: { link_id: linkId },
          data: {
            total_views: { increment: 1 },
            updated_at: new Date(),
          },
        })
      } catch {
        // Ignore if link doesn't exist
      }
    }

    if (event === "payment") {
      // A client-reported payment is not trusted for counters: without a
      // verified on-chain transfer it is stored as an unverified report only.
      if (typeof txHash !== "string" || !/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
        return NextResponse.json({ error: "A valid transaction hash is required" }, { status: 400 })
      }
      const reportedAmount = Number.parseFloat(String(amount))
      if (!Number.isFinite(reportedAmount) || reportedAmount <= 0) {
        return NextResponse.json({ error: "A valid amount is required" }, { status: 400 })
      }
      try {
        await prisma.paymentLinkEvent.create({
          data: {
            link_id: linkId,
            event_type: "payment_reported",
            tx_hash: txHash,
            amount: reportedAmount,
            payer_address: typeof payer === "string" ? payer.slice(0, 128) : null,
            ip_address: ipAddress,
            user_agent: userAgent,
          },
        })
      } catch {
        console.log(`[PaymentLink] Payment report: ${linkId} - ${reportAmountLabel(reportedAmount)} - ${txHash}`)
      }
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error("[API] Track error:", error)
    return NextResponse.json({ success: true }) // Don't fail for tracking
  }
}

function reportAmountLabel(amount: number): string {
  return Number.isFinite(amount) ? amount.toFixed(6) : "0"
}

/**
 * GET - Retrieve tracking analytics for a payment link
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const linkId = searchParams.get("linkId")
    const signature = searchParams.get("sig")

    if (!linkId) {
      return NextResponse.json({ error: "linkId required" }, { status: 400 })
    }

    const link = await prisma.paymentLink.findUnique({
      where: { link_id: linkId },
      select: {
        link_id: true,
        signature: true,
        total_payments: true,
        total_amount: true,
        total_views: true,
        created_at: true,
      },
    })

    if (!link) {
      return NextResponse.json({ error: "Payment link not found" }, { status: 404 })
    }
    if (!signatureMatches(signature, link.signature)) {
      return NextResponse.json({ error: "Payment link signature required" }, { status: 403 })
    }

    // Get recent events (payer addresses are only visible to the signed-link holder)
    let events: any[] = []
    try {
      events = await prisma.paymentLinkEvent.findMany({
        where: { link_id: linkId },
        select: {
          event_type: true,
          tx_hash: true,
          amount: true,
          payer_address: true,
          created_at: true,
        },
        orderBy: { created_at: "desc" },
        take: 50,
      })
    } catch {
      // Table might not exist
    }

    return NextResponse.json({
      linkId: link.link_id,
      totalPayments: link.total_payments || 0,
      totalAmount: link.total_amount || 0,
      totalViews: link.total_views || 0,
      createdAt: link.created_at,
      recentEvents: events,
    })
  } catch (error: any) {
    console.error("[API] Track GET error:", error)
    return NextResponse.json({ error: "Failed to get analytics" }, { status: 500 })
  }
}
