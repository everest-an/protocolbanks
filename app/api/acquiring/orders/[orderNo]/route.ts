/**
 * Order Details API
 */

import { type NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { withAuth } from "@/lib/middleware/api-auth"
import { sessionOwnsMerchant } from "@/lib/acquiring/merchant-auth"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ orderNo: string }> },
) {
  try {
    const { orderNo } = await params

    // Get order information
    const order = await prisma.acquiringOrder.findUnique({
      where: { order_no: orderNo },
    })

    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 })
    }

    // Get merchant information
    const merchant = await prisma.merchant.findUnique({
      where: { id: order.merchant_id },
      select: { name: true, logo_url: true, wallet_address: true },
    })

    // Check if order is expired
    if (new Date(order.expires_at) < new Date() && order.status === "pending") {
      await prisma.acquiringOrder.update({
        where: { id: order.id },
        data: { status: "expired" },
      })
      order.status = "expired"
    }

    // Public checkout projection: never expose merchant webhook URL, payer
    // identity or internal row id.
    const { notify_url: _notifyUrl, payer_address: _payerAddress, id: _id, ...publicOrder } = order
    return NextResponse.json({
      success: true,
      order: {
        ...publicOrder,
        merchant_name: merchant?.name,
        merchant_logo: merchant?.logo_url,
        merchant_wallet_address: merchant?.wallet_address,
      },
    })
  } catch (error: any) {
    console.error("[API] Order fetch error:", error)
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 })
  }
}

// Update order status (payment callback)
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ orderNo: string }> },
) {
  return withAuth(async (req, callerAddress) => {
    try {
      const { orderNo } = await params
      const existing = await prisma.acquiringOrder.findUnique({ where: { order_no: orderNo } })
      if (!existing) {
        return NextResponse.json({ error: "Order not found" }, { status: 404 })
      }
      // Only the owning merchant (session or merchant API key) may mutate an order.
      if (!(await sessionOwnsMerchant(req, existing.merchant_id))) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 })
      }
      const body = await req.json()
      const { status, payment_method, payer_address, tx_hash } = body

      // Marking paid requires on-chain verification via the public verify endpoint;
      // never accept a client-supplied tx hash as proof of payment here.
      if (status === "paid") {
        return NextResponse.json(
          {
            error:
              "Use POST /api/acquiring/orders/{orderNo}/verify with the on-chain transaction hash to settle this order",
          },
          { status: 409 },
        )
      }
      if (!["expired", "cancelled", "failed"].includes(String(status))) {
        return NextResponse.json({ error: "Invalid order status transition" }, { status: 400 })
      }

      const updateData: { status: string; updated_at: Date; payment_method?: string; payer_address?: string; tx_hash?: string } = {
        status,
        updated_at: new Date(),
      }
      if (typeof payment_method === "string") updateData.payment_method = payment_method
      if (typeof payer_address === "string") updateData.payer_address = payer_address
      if (typeof tx_hash === "string" && /^0x[a-fA-F0-9]{64}$/.test(tx_hash)) updateData.tx_hash = tx_hash

      const order = await prisma.acquiringOrder.update({
        where: { order_no: orderNo },
        data: updateData,
      })

      return NextResponse.json({ success: true, order })
    } catch (error: any) {
      console.error("[API] Order update error:", error)
      return NextResponse.json({ error: "Internal server error" }, { status: 500 })
    }
  }, { component: 'acquiring-orders-id' })(request)
}
