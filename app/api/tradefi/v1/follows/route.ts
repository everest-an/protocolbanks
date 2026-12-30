import { NextRequest } from 'next/server'
import { z } from 'zod'
import { followFailure, followIdentity } from '@/lib/server/tradefi/follow-http'
import { confirmFollow, getFollows } from '@/lib/server/tradefi/follows'
import { failure, success } from '@/lib/server/tradefi/http'

const confirmSchema = z.object({ previewId: z.string().uuid(), acceptedTermsVersion: z.string().min(1), channelRef: z.string().min(1).max(100).regex(/^[\x21-\x7e]+$/).nullable() }).strict()
export async function POST(request: NextRequest) {
  const auth = await followIdentity(request, true)
  if (auth.error) return auth.error
  let body: unknown
  try { body = await request.json() } catch { return failure('INVALID_INPUT', 400) }
  const parsed = confirmSchema.safeParse(body)
  if (!parsed.success) return failure('INVALID_INPUT', 400)
  try { return success(await confirmFollow(auth.owner!, auth.key!, parsed.data), 201) } catch (error) { return followFailure(error) }
}
export async function GET(request: NextRequest) {
  const auth = await followIdentity(request, false)
  if (auth.error) return auth.error
  try { return success({ items: await getFollows(auth.owner!), nextCursor: null }) } catch (error) { return followFailure(error) }
}
