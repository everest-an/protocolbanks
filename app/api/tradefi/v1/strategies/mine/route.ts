import { NextRequest } from 'next/server'
import { followIdentity } from '@/lib/server/tradefi/follow-http'
import { StrategyStore, strategyFailure } from '@/lib/server/tradefi/strategy-store'
import { success } from '@/lib/server/tradefi/http'
import { pool } from '@/lib/server/tradefi/follows'

export async function GET(request: NextRequest) {
  const auth = await followIdentity(request, false)
  if (auth.error) return auth.error
  try {
    const store = new StrategyStore(pool())
    return success({ items: await store.listByAuthor(auth.owner!), nextCursor: null })
  } catch (error) {
    return strategyFailure(error)
  }
}
