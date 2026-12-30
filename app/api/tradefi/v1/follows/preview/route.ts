import { NextRequest } from 'next/server'
import { followFailure, followIdentity } from '@/lib/server/tradefi/follow-http'
import { previewFollow, validateFollowConfig } from '@/lib/server/tradefi/follows'
import { failure, success } from '@/lib/server/tradefi/http'

export async function POST(request: NextRequest) {
  const auth = await followIdentity(request, true)
  if (auth.error) return auth.error
  let body: unknown
  try { body = await request.json() } catch { return failure('INVALID_INPUT', 400) }
  try { return success(await previewFollow(auth.owner!, auth.key!, validateFollowConfig(body))) } catch (error) { return followFailure(error) }
}
