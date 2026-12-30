import { NextRequest } from 'next/server'
import { z } from 'zod'
import { followIdentity } from '@/lib/server/tradefi/follow-http'
import { listStrategies, parseDiscoveryQuery } from '@/lib/server/tradefi/discovery'
import { StrategyStore, strategyFailure } from '@/lib/server/tradefi/strategy-store'
import { failure, success } from '@/lib/server/tradefi/http'
import { pool } from '@/lib/server/tradefi/follows'

const createSchema = z.object({
  name: z.string().min(1).max(200),
  kind: z.enum(['rules', 'leader']),
  thesis: z.string().min(1).max(2000),
  lossScenario: z.string().min(1).max(2000),
  signalSourceId: z.string().min(1).max(100),
}).strict()

export async function GET(request: NextRequest) {
  let query: ReturnType<typeof parseDiscoveryQuery>
  try { query = parseDiscoveryQuery(request.nextUrl.searchParams) } catch { return failure('INVALID_QUERY', 400) }
  try { return success(await listStrategies(query)) } catch { return failure('DATABASE_UNAVAILABLE', 503, true) }
}

// R7/P2: 作者建草稿（API.md 作者 POST 契约接线）；作者身份只来自会话。
export async function POST(request: NextRequest) {
  const auth = await followIdentity(request, true)
  if (auth.error) return auth.error
  let body: unknown
  try { body = await request.json() } catch { return failure('INVALID_INPUT', 400) }
  const parsed = createSchema.safeParse(body)
  if (!parsed.success) return failure('INVALID_INPUT', 400)
  try {
    const store = new StrategyStore(pool())
    const result = await store.createDraft(auth.owner!, parsed.data)
    return success(result, 201)
  } catch (error) { return strategyFailure(error) }
}
