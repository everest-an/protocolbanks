/**
 * Invoice API
 *
 * Create and manage payment invoices for merchants
 */

import { type NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import crypto from "crypto"
import { withAuth } from "@/lib/middleware/api-auth"

// Generate secure invoice ID
function generateInvoiceId(): string {
  return `INV-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`
}

// Singleton random fallback generated once per instance (never use a static default)
let _fallbackSecret: string | null = null
function getPaymentLinkSecret(): string {
  const configured = process.env.PAYMENT_LINK_SECRET
  if (configured) return configured
  if (!_fallbackSecret) {
    _fallbackSecret = crypto.randomBytes(32).toString("hex")
    console.warn("[Invoice] PAYMENT_LINK_SECRET not configured — using random per-instance secret. Links will NOT survive redeployments.")
  }
  return _fallbackSecret
}

// Generate payment link signature
function generateSignature(data: string): string {
  return crypto.createHmac("sha256", getPaymentLinkSecret()).update(data).digest("hex").slice(0, 16)
}

function signatureMatches(supplied: unknown, expected: unknown): boolean {
  if (typeof supplied !== "string" || typeof expected !== "string" || !expected) return false
  const a = Buffer.from(supplied, "utf8")
  const b = Buffer.from(expected, "utf8")
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

const INVOICE_STATUSES = new Set(["pending", "paid", "expired", "cancelled"])

export const POST = withAuth(async (request: NextRequest, callerAddress: string) => {
  try {
    const body = await request.json()
    const { recipientAddress, amount, token, chain, description, merchantName, expiresIn, metadata, amountFiat, fiatCurrency } = body

    // Validate required fields
    // Accept EVM (0x...) and TRON (T...) addresses
    const isEVM = /^0x[a-fA-F0-9]{40}$/.test(recipientAddress)
    const isTRON = /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(recipientAddress)
    if (!recipientAddress || (!isEVM && !isTRON)) {
      return NextResponse.json({ error: "Invalid recipient address. Supports EVM (0x...) and TRON (T...) formats." }, { status: 400 })
    }

    if (!amount || isNaN(parseFloat(amount)) || parseFloat(amount) <= 0) {
      return NextResponse.json({ error: "Invalid amount" }, { status: 400 })
    }

    // Generate invoice
    const invoiceId = generateInvoiceId()
    const expiresAt = new Date(Date.now() + (expiresIn || 24 * 60 * 60 * 1000)) // Default 24 hours

    // Generate signature for payment link
    const signatureData = `${invoiceId}|${recipientAddress}|${amount}|${token || "USDC"}`
    const signature = generateSignature(signatureData)

    let invoice;
    try {
        invoice = await prisma.invoice.create({
            data: {
                invoice_id: invoiceId,
                recipient_address: recipientAddress,
                amount: parseFloat(amount),
                amount_fiat: amountFiat ? parseFloat(amountFiat) : null,
                fiat_currency: fiatCurrency || null,
                token: token || (isTRON ? "USDT" : "USDC"),
                chain: chain || (isTRON ? "TRON" : "Ethereum"),
                description,
                merchant_name: merchantName,
                status: "pending",
                signature,
                expires_at: expiresAt,
                customer_name: metadata?.customerName,
                customer_email: metadata?.customerEmail,
                metadata: metadata || {},
            }
        });
    } catch (err: any) {
        console.warn("[API] Prisma Create Error:", err.message);
        if (process.env.NODE_ENV === "production") {
          return NextResponse.json({ error: "Failed to create invoice" }, { status: 500 })
        }
        // Fallback for local demo only
        invoice = {
            id: crypto.randomUUID(),
            invoice_id: invoiceId,
            recipient_address: recipientAddress,
            amount: parseFloat(amount),
            amount_fiat: amountFiat ? parseFloat(amountFiat) : null,
            fiat_currency: fiatCurrency || null,
            token: token || (isTRON ? "USDT" : "USDC"),
            chain: chain || (isTRON ? "TRON" : "Ethereum"),
            description,
            merchant_name: merchantName,
            status: "pending",
            signature,
            expires_at: expiresAt.toISOString(),
            created_at: new Date().toISOString(),
            metadata: metadata || {},
            customer_name: metadata?.customerName,
            customer_email: metadata?.customerEmail,
        }
    }

    // Generate payment link (the configured value is a bare domain in some
    // deployments, which would otherwise produce a relative href)
    const configuredBase = process.env.NEXT_PUBLIC_APP_URL || "https://protocol-banks.vercel.app"
    const baseUrl = /^https?:\/\//i.test(configuredBase) ? configuredBase : `https://${configuredBase}`
    const paymentLink = `${baseUrl}/pay?invoice=${invoiceId}&sig=${signature}`

    return NextResponse.json({
      success: true,
      invoice,
      paymentLink,
      qrCodeData: paymentLink,
    })
  } catch (error: any) {
    console.error("[API] Invoice creation error:", error)
    return NextResponse.json({ error: error.message || "Failed to create invoice" }, { status: 500 })
  }
}, { component: 'invoice' })

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const invoiceId = searchParams.get("id")
    const signature = searchParams.get("sig")

    if (!invoiceId) {
      return NextResponse.json({ error: "Invoice ID required" }, { status: 400 })
    }

    if (!signature) {
      return NextResponse.json({ error: "Signature required to view invoice" }, { status: 403 })
    }

    const invoice = await prisma.invoice.findUnique({
        where: { invoice_id: invoiceId }
    });

    if (!invoice && process.env.NEXT_PUBLIC_ALLOW_DEMO_MODE !== 'false') {
        // Mock fallback not strictly implemented here for GET to enforce DB usage,
        // but could be added if needed.
        return NextResponse.json({ error: "Invoice not found" }, { status: 404 })
    } else if (!invoice) {
        return NextResponse.json({ error: "Invoice not found" }, { status: 404 })
    }

    // Security: the signed link signature is the read capability for an invoice.
    if (!signatureMatches(signature, invoice.signature)) {
        return NextResponse.json({ error: "Invalid signature" }, { status: 403 })
    }

    return NextResponse.json({ success: true, invoice })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

// Update invoice status (e.g., after payment)
export const PATCH = withAuth(async (request: NextRequest, callerAddress: string) => {
  try {
    const body = await request.json()
    const { invoiceId, status, txHash, paidBy, signature: bodySignature } = body

    if (!invoiceId || typeof invoiceId !== "string" || !status || typeof status !== "string") {
      return NextResponse.json({ error: "Invoice ID and status required" }, { status: 400 })
    }
    if (!INVOICE_STATUSES.has(status)) {
      return NextResponse.json({ error: "Invalid invoice status" }, { status: 400 })
    }
    const existing = await prisma.invoice.findUnique({ where: { invoice_id: invoiceId } })
    if (!existing) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 })
    }
    // The signed invoice link signature is the capability to mutate status;
    // otherwise any authenticated wallet could mark any invoice paid by ID.
    const suppliedSignature =
      typeof bodySignature === "string"
        ? bodySignature
        : new URL(request.url).searchParams.get("sig")
    if (!signatureMatches(suppliedSignature, existing.signature)) {
      return NextResponse.json({ error: "Invoice signature required" }, { status: 403 })
    }

    const updateData: { status: string; tx_hash?: string; customer_wallet?: string; paid_at?: Date } = {
      status,
    }

    if (txHash !== undefined && txHash !== null && txHash !== "") {
      if (typeof txHash !== "string" || !/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
        return NextResponse.json({ error: "Invalid transaction hash" }, { status: 400 })
      }
      updateData.tx_hash = txHash
    }
    // The Invoice model has no `paid_by` column: writing one makes Prisma reject
    // the whole update ("Unknown argument `paid_by`") and the endpoint answers
    // 500 — i.e. marking an invoice paid failed for any caller that supplied the
    // payer. The payer address belongs on `customer_wallet`.
    if (paidBy !== undefined && paidBy !== null && paidBy !== "") {
      if (typeof paidBy !== "string" || paidBy.length > 128) {
        return NextResponse.json({ error: "Invalid payer" }, { status: 400 })
      }
      updateData.customer_wallet = paidBy
    }
    if (status === "paid") updateData.paid_at = new Date()

    const invoice = await prisma.invoice.update({
        where: { invoice_id: invoiceId },
        data: updateData
    });

    return NextResponse.json({ success: true, invoice })
  } catch (error: any) {
    console.error("[API] Invoice update error:", error)
    return NextResponse.json({ error: error.message || "Failed to update invoice" }, { status: 500 })
  }
}, { component: 'invoice' })
