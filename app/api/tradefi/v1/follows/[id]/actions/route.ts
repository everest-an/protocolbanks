import { NextRequest } from 'next/server'
import { z } from 'zod'
import { followFailure, followIdentity } from '@/lib/server/tradefi/follow-http'
import { followAction, getFollows } from '@/lib/server/tradefi/follows'
import { failure, success } from '@/lib/server/tradefi/http'

const schema = z.object({
  expectedVersion: z.number().int().min(1),
  action: z.enum(['pause', 'resume', 'stop']),
  exit: z.enum(['keep', 'close']).optional(),
}).strict().refine(v => v.action !== 'stop' || v.exit !== undefined, { message: 'stop requires exit' })

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await followIdentity(request, true)
  if (auth.error) return auth.error
  let body: unknown
  try { body = await request.json() } catch { return failure('INVALID_INPUT', 400) }
  const parsed = schema.safeParse(body)
  if (!parsed.success) return failure('INVALID_INPUT', 400)
  try {
    const followId = (await context.params).id
    const { result, pending } = await followAction(auth.owner!, followId, auth.key!, parsed.data)
    // Contract: the response is the full Follow shape, assembled by the SAME
    // detail assembler as GET /follows/{id}; 202 (pending orders) attaches the
    // current snapshot too.
    const snapshot = (await getFollows(auth.owner!, followId))[0]
    return success(snapshot ?? result, pending ? 202 : 200)
  } catch (error) { return followFailure(error) }
}
