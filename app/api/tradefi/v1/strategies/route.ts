import { NextRequest } from 'next/server'
import { listStrategies, parseDiscoveryQuery } from '@/lib/server/tradefi/discovery'
import { failure, success } from '@/lib/server/tradefi/http'

export async function GET(request: NextRequest) {
  let query: ReturnType<typeof parseDiscoveryQuery>
  try { query = parseDiscoveryQuery(request.nextUrl.searchParams) } catch { return failure('INVALID_QUERY', 400) }
  try { return success(await listStrategies(query)) } catch { return failure('DATABASE_UNAVAILABLE', 503, true) }
}
