import { NextRequest } from 'next/server'
import { followFailure, followIdentity } from '@/lib/server/tradefi/follow-http'
import { getStatement } from '@/lib/server/tradefi/statements'
import { success } from '@/lib/server/tradefi/http'

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await followIdentity(request, false)
  if (auth.error) return auth.error
  try { return success(await getStatement(auth.owner!, (await context.params).id)) } catch (error) { return followFailure(error) }
}
