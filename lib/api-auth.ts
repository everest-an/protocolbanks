/**
 * Shared API Route Authentication
 *
 * Resolves the caller's wallet address from a verifiable credential only:
 * 0. Authorization: Bearer <JWT> header (AI agents / wallet users via SIWE)
 * 1. httpOnly session cookie (email / OAuth users with an embedded wallet)
 *
 * SECURITY: client-supplied `x-wallet-address`, `x-user-address` and the
 * `?wallet=` query parameter are NOT authentication. They used to be trusted
 * here, which let any caller claim an arbitrary wallet. This helper is kept for
 * access-mode selection (Rango demo vs real) and must never be used for
 * authorization.
 */

import { type NextRequest } from 'next/server'
import { verifyJwt } from '@/lib/auth/jwt'
import { verifySession } from '@/lib/auth/session'

function isEvmAddress(address: string): boolean {
  return /^0x[a-fA-F0-9]{40}$/i.test(address)
}

function isTronAddress(address: string): boolean {
  return /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(address)
}

function isSupportedAddress(address: string | null): address is string {
  if (!address) return false
  return isEvmAddress(address) || isTronAddress(address)
}

function normalizeAddress(address: string): string {
  return isEvmAddress(address) ? address.toLowerCase() : address
}

/** Non-security UI hint only; never use to bypass payment or authentication. */
export function isTestModeRequest(request: NextRequest): boolean {
  return request.headers.get('x-test-mode') === 'true'
}

export async function getRequestAccessMode(request: NextRequest): Promise<'demo' | 'real'> {
  const walletAddress = await getAuthenticatedAddress(request)
  return walletAddress ? 'real' : 'demo'
}

export async function getAuthenticatedAddress(request: NextRequest): Promise<string | null> {
  // 1. Bearer JWT (SIWE-issued)
  const authHeader = request.headers.get('authorization')
  if (authHeader?.startsWith('Bearer ')) {
    try {
      const payload = await verifyJwt(authHeader.slice(7))
      if (payload?.sub && isSupportedAddress(payload.sub)) {
        return normalizeAddress(payload.sub)
      }
    } catch {
      // Invalid/expired JWT — fall through to the session cookie.
    }
  }

  // 2. httpOnly session cookie (email / OAuth users)
  try {
    const session = await verifySession()
    if (session?.walletAddress && isSupportedAddress(session.walletAddress)) {
      return normalizeAddress(session.walletAddress)
    }
  } catch {
    // cookies() unavailable outside a request scope (e.g. unit tests).
  }

  return null
}
