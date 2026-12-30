import { NextRequest } from 'next/server'
import { z } from 'zod'
import { followFailure, followIdentity } from '@/lib/server/tradefi/follow-http'
import { disputeStatement } from '@/lib/server/tradefi/statements'
import { failure, success } from '@/lib/server/tradefi/http'

const schema = z.object({ expectedVersion: z.number().int().min(1), reason: z.string().min(1).max(500) }).strict()

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await followIdentity(request, true)
  if (auth.error) return auth.error
  let body: unknown
  try { body = await request.json() } catch { return failure('INVALID_INPUT', 400) }
  const parsed = schema.safeParse(body)
  if (!parsed.success) return failure('INVALID_INPUT', 400)
  try {
    const r = await disputeStatement(auth.owner!, (await context.params).id, parsed.data)
    return success(r)
  } catch (error) { return followFailure(error) }
}
