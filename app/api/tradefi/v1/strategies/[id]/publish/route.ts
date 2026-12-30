import { NextRequest } from 'next/server'
import { z } from 'zod'
import { followIdentity } from '@/lib/server/tradefi/follow-http'
import { StrategyStore, strategyFailure } from '@/lib/server/tradefi/strategy-store'
import { failure, success } from '@/lib/server/tradefi/http'
import { pool } from '@/lib/server/tradefi/follows'

const publishSchema = z.object({
  expectedVersion: z.number().int().min(1),
  revisionId: z.string().min(1).max(100),
}).strict()

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await followIdentity(request, true)
  if (auth.error) return auth.error
  const { id } = await context.params
  let body: unknown
  try { body = await request.json() } catch { return failure('INVALID_INPUT', 400) }
  const parsed = publishSchema.safeParse(body)
  if (!parsed.success) return failure('INVALID_INPUT', 400)
  try {
    const store = new StrategyStore(pool())
    return success(await store.publish(auth.owner!, id, parsed.data))
  } catch (error) { return strategyFailure(error) }
}
