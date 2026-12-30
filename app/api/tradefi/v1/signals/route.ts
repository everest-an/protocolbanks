import { NextRequest } from 'next/server'
import { z } from 'zod'
import { followFailure, followIdentity } from '@/lib/server/tradefi/follow-http'
import { SignalStore, SignalStoreError } from '@/lib/server/tradefi/signal-store'
import { runSignalExecutions } from '@/lib/server/tradefi/execution-engine'
import { pool } from '@/lib/server/tradefi/follows'
import { failure, success } from '@/lib/server/tradefi/http'

const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/
const schema = z.object({
  signalId: z.string().min(1).max(200),
  revisionId: z.string().min(1).max(100),
  sequence: z.number().int().min(1),
  symbol: z.literal('BTC/USDT'),
  targetBps: z.number().int().min(0).max(10000),
  observedAt: z.string().regex(iso),
  expiresAt: z.string().regex(iso),
}).strict()

// Author identity comes from the verified session only; prices come from the
// trusted isolated sim market (paper_sim.market_ticks), never from client JSON.
export async function POST(request: NextRequest) {
  const auth = await followIdentity(request, true)
  if (auth.error) return auth.error
  let body: unknown
  try { body = await request.json() } catch { return failure('INVALID_INPUT', 400) }
  const parsed = schema.safeParse(body)
  if (!parsed.success) return failure('INVALID_INPUT', 400)
  try {
    const tick = await pool().query('SELECT price_units FROM paper_sim.market_ticks ORDER BY id DESC LIMIT 1')
    if (!tick.rowCount) return failure('MARKET_CLOSED', 503, true)
    const store = new SignalStore(pool())
    const result = await store.accept({ authorId: auth.owner!, revisionId: parsed.data.revisionId }, parsed.data)
    const executions = await runSignalExecutions(
      { signalId: result.signalId, revisionId: parsed.data.revisionId, targetBps: parsed.data.targetBps },
      BigInt(tick.rows[0].price_units),
    )
    return success({ signalId: result.signalId, status: result.status, acceptedAt: result.acceptedAt, executions })
  } catch (error) {
    if (error instanceof SignalStoreError) {
      const status = error.code === 'CONFLICT' ? 409 : error.code === 'NOT_FOUND' ? 404 : error.code === 'FORBIDDEN' ? 403 : 400
      return failure(error.code, status)
    }
    return followFailure(error)
  }
}
