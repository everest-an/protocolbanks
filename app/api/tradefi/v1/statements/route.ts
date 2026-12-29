import { NextRequest } from 'next/server'
import { z } from 'zod'
import { followFailure, followIdentity } from '@/lib/server/tradefi/follow-http'
import { listStatements } from '@/lib/server/tradefi/statements'
import { success } from '@/lib/server/tradefi/http'

export async function GET(request: NextRequest) {
  const auth = await followIdentity(request, false)
  if (auth.error) return auth.error
  const period = request.nextUrl.searchParams.get('period')
  if (period !== null && !/^\d{4}-\d{2}$/.test(period)) {
    const { failure } = await import('@/lib/server/tradefi/http')
    return failure('INVALID_INPUT', 400)
  }
  try { return success({ items: await listStatements(auth.owner!, period ?? undefined), nextCursor: null }) } catch (error) { return followFailure(error) }
}
