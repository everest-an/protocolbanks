import { NextRequest } from 'next/server'
import { verifySession } from '@/lib/auth/session'
import { validateCSRFToken, validateOrigin } from '@/lib/security/security-middleware'
import { failure } from './http'
import { FollowError } from './follows'
import { allowTradefiRequest } from './rate-limit'

export async function followIdentity(request: NextRequest, write: boolean) {
  const session = await verifySession()
  if (!session?.userId) return { error: failure('UNAUTHENTICATED', 401) }
  if (write && (!validateCSRFToken(request).valid || !validateOrigin(request).valid)) return { error: failure('CSRF_INVALID', 403) }
  const key = request.headers.get('Idempotency-Key')
  if (write && (!key || key.length > 200 || !/^[\x21-\x7e]+$/.test(key))) return { error: failure('IDEMPOTENCY_KEY_REQUIRED', 400) }
  if (!(await allowTradefiRequest(session.userId, write))) return { error: failure('RATE_LIMITED', 429, true) }
  return { owner: session.userId, key: key ?? '' }
}
export function followFailure(error: unknown) {
  if (error instanceof FollowError) {
    if (error.code === 'FOLLOW_NOT_FOUND') return failure('FOLLOW_NOT_FOUND', 404)
    if (error.code === 'VERSION_CONFLICT' || error.code === 'ACTION_INVALID' || error.code === 'STOPPED_FINAL') return failure(error.code, 409)
    const status = error.code === 'STRATEGY_NOT_FOUND' || error.code === 'PREVIEW_NOT_FOUND' || error.code === 'REVERSAL_TARGET_NOT_FOUND' ? 404 : error.code === 'BUDGET_EXCEEDED' || error.code === 'CHANNEL_INVALID' || error.code === 'REVERSAL_INVALID' ? 422 : 409
    return failure(error.code, status)
  }
  if (error instanceof Error && ('issues' in error || error.message === 'INVALID_CONFIG')) return failure('INVALID_INPUT', 400)
  if (typeof error === 'object' && error && 'code' in error && error.code === '23514') return failure('BUDGET_EXCEEDED', 422)
  if (typeof error === 'object' && error && 'code' in error && error.code === '42501') return failure('FORBIDDEN', 403)
  return failure('DATABASE_UNAVAILABLE', 503, true)
}
