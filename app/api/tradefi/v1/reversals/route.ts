import { NextRequest } from 'next/server'
import { z } from 'zod'
import { followFailure, followIdentity } from '@/lib/server/tradefi/follow-http'
import { failure, success } from '@/lib/server/tradefi/http'
import { isOpsSubject, recordReversal } from '@/lib/server/tradefi/reversals'

// R4 冲正入口：仅 ops 白名单会话可调用（TRADEFI_OPS_USERS）；POST 追加冲正行，不改历史。
const schema = z.union([
  z.object({
    target: z.literal('valuation'), fillId: z.number().int().positive(), asset: z.enum(['BTC', 'USDT']),
    usdUnitsDelta: z.number().int(), reason: z.string().min(1).max(1000),
    correctedRate: z.number().positive().optional(), correctedRateSource: z.string().min(1).max(100).optional(),
  }).strict(),
  z.object({
    target: z.literal('chain_tx'), txid: z.string().min(1).max(200),
    field: z.enum(['amount_units', 'fee_usd_units', 'fee_native_units']),
    unitsDelta: z.number().int(), reason: z.string().min(1).max(1000),
    correctedUsdRate: z.number().positive().optional(), correctedUsdRateSource: z.string().min(1).max(100).optional(),
  }).strict(),
])

export async function POST(request: NextRequest) {
  const auth = await followIdentity(request, true)
  if (auth.error) return auth.error
  if (!isOpsSubject(auth.owner!)) return failure('FORBIDDEN', 403)
  let body: unknown
  try { body = await request.json() } catch { return failure('INVALID_INPUT', 400) }
  const parsed = schema.safeParse(body)
  if (!parsed.success) return failure('INVALID_INPUT', 400)
  try { return success(await recordReversal(parsed.data)) } catch (error) { return followFailure(error) }
}
