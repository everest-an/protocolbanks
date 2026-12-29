import { NextRequest } from 'next/server'
import { followFailure, followIdentity } from '@/lib/server/tradefi/follow-http'
import { getPaperPortfolio } from '@/lib/server/tradefi/paper-queries'
import { success } from '@/lib/server/tradefi/http'

export async function GET(request: NextRequest) {
  const auth = await followIdentity(request, false)
  if (auth.error) return auth.error
  try { return success(await getPaperPortfolio(auth.owner!)) } catch (error) { return followFailure(error) }
}
