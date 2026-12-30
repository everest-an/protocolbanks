import crypto from "node:crypto"
import type { NextRequest } from "next/server"
import { prisma } from "@/lib/prisma"
import { verifySession } from "@/lib/auth/session"

export function getApiKeyCredentials(request: NextRequest): { keyId: string; keySecret: string } | null {
  const header = request.headers.get("x-api-key") || request.headers.get("authorization")
  if (!header) return null
  const value = header.replace(/^Bearer\s+/i, "").trim()
  const separator = value.indexOf(":")
  if (separator <= 0) return null
  return {
    keyId: value.slice(0, separator),
    keySecret: value.slice(separator + 1),
  }
}

/**
 * Authenticate an acquiring merchant via a merchant API key (`keyId:secret`)
 * or an authenticated user session scoped to the merchant id. Never trust a
 * client-supplied merchant id without one of these credentials.
 */
export async function authenticateMerchant(request: NextRequest, merchantId?: string) {
  const credentials = getApiKeyCredentials(request)
  if (credentials) {
    const apiKey = await prisma.merchantApiKey.findUnique({
      where: { key_id: credentials.keyId },
      include: { merchant: true },
    })
    if (!apiKey) return null
    const suppliedHash = crypto.createHash("sha256").update(credentials.keySecret).digest("hex")
    const supplied = Buffer.from(suppliedHash, "utf8")
    const expected = Buffer.from(apiKey.key_secret_hash, "utf8")
    if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) return null
    if (apiKey.merchant.status !== "active") return null
    if (merchantId && merchantId !== apiKey.merchant_id) return null
    return apiKey.merchant
  }

  const session = await verifySession()
  if (!session || !merchantId) return null
  return prisma.merchant.findFirst({ where: { id: merchantId, user_id: session.userId } })
}

/** True when the authenticated session owns the merchant (no API key required). */
export async function sessionOwnsMerchant(request: NextRequest, merchantId: string): Promise<boolean> {
  const credentials = getApiKeyCredentials(request)
  if (credentials) {
    const merchant = await authenticateMerchant(request, merchantId)
    return Boolean(merchant)
  }
  const session = await verifySession()
  if (!session) return false
  const merchant = await prisma.merchant.findFirst({
    where: { id: merchantId, user_id: session.userId },
    select: { id: true },
  })
  return Boolean(merchant)
}
