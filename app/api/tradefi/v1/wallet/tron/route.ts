import { NextRequest } from "next/server"
import { followIdentity } from "@/lib/server/tradefi/follow-http"
import { failure } from "@/lib/server/tradefi/http"

export const dynamic = "force-dynamic"

/**
 * GET /api/tradefi/v1/wallet/tron
 *
 * Read-only TRON binding view. No production read-only binding/provider is
 * configured yet, so authenticated users get the documented WALLET_UNBOUND
 * state instead of fabricated balances. Never signs or requests a wallet
 * transaction; balances here are display-only and never part of paper equity.
 */
export async function GET(request: NextRequest) {
  const auth = await followIdentity(request, false)
  if (auth.error) return auth.error
  return failure("WALLET_UNBOUND", 409)
}
