import { getLeader } from '@/lib/server/tradefi/discovery'
import { failure, success } from '@/lib/server/tradefi/http'

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const data = await getLeader((await context.params).id)
    return data ? success(data) : failure('NOT_FOUND', 404)
  } catch { return failure('DATABASE_UNAVAILABLE', 503, true) }
}
