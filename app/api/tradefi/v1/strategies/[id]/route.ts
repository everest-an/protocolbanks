import { NextRequest } from 'next/server'
import { getStrategy, parseDiscoveryQuery } from '@/lib/server/tradefi/discovery'
import { failure, success } from '@/lib/server/tradefi/http'

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try { parseDiscoveryQuery(request.nextUrl.searchParams) } catch { return failure('INVALID_QUERY', 400) }
  try {
    const data = await getStrategy((await context.params).id)
    return data ? success(data) : failure('NOT_FOUND', 404)
  } catch { return failure('DATABASE_UNAVAILABLE', 503, true) }
}
