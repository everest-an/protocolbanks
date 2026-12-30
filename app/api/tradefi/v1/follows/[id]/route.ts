import { NextRequest } from 'next/server'
import { followFailure, followIdentity } from '@/lib/server/tradefi/follow-http'
import { getFollows } from '@/lib/server/tradefi/follows'
import { failure, success } from '@/lib/server/tradefi/http'

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await followIdentity(request, false)
  if (auth.error) return auth.error
  try {
    const data = (await getFollows(auth.owner!, (await context.params).id))[0]
    return data ? success(data) : failure('NOT_FOUND', 404)
  } catch (error) { return followFailure(error) }
}
