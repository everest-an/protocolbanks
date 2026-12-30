import { NextRequest } from 'next/server'
import { z } from 'zod'
import { followIdentity } from '@/lib/server/tradefi/follow-http'
import { StrategyStore, strategyFailure } from '@/lib/server/tradefi/strategy-store'
import { failure, success } from '@/lib/server/tradefi/http'
import { pool } from '@/lib/server/tradefi/follows'

const reviseSchema = z.object({
  expectedVersion: z.number().int().min(1),
  thesis: z.string().min(1).max(2000),
  lossScenario: z.string().min(1).max(2000),
}).strict()

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await followIdentity(request, true)
  if (auth.error) return auth.error
  const { id } = await context.params
  let body: unknown
  try { body = await request.json() } catch { return failure('INVALID_INPUT', 400) }
  const parsed = reviseSchema.safeParse(body)
  if (!parsed.success) return failure('INVALID_INPUT', 400)
  try {
    const store = new StrategyStore(pool())
    return success(await store.revise(auth.owner!, id, parsed.data))
  } catch (error) { return strategyFailure(error) }
}
