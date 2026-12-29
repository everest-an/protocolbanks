import { NextRequest } from 'next/server'
import { z } from 'zod'
import { followFailure, followIdentity } from '@/lib/server/tradefi/follow-http'
import { closePeriod } from '@/lib/server/tradefi/statements'
import { failure, success } from '@/lib/server/tradefi/http'
import { isOpsSubject } from '@/lib/server/tradefi/reversals'

const schema = z.object({ period: z.string().regex(/^\d{4}-\d{2}$/) }).strict()

// Trusted monthly close entry. Bug-B: admin gate — only ops whitelist
// (TRADEFI_OPS_USERS) may close a period; everyone else gets 403.
export async function POST(request: NextRequest) {
  const auth = await followIdentity(request, true)
  if (auth.error) return auth.error
  if (!isOpsSubject(auth.owner!)) return failure('FORBIDDEN', 403)
  let body: unknown
  try { body = await request.json() } catch { return failure('INVALID_INPUT', 400) }
  const parsed = schema.safeParse(body)
  if (!parsed.success) return failure('INVALID_INPUT', 400)
  try { return success(await closePeriod(parsed.data.period)) } catch (error) { return followFailure(error) }
}
