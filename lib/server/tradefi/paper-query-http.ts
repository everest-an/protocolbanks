import { NextRequest } from 'next/server'
import { followIdentity } from './follow-http'
import { failure } from './http'

export async function paperQueryUnavailable(request: NextRequest) {
  const auth = await followIdentity(request, false)
  if (auth.error) return auth.error
  return failure('SIMULATION_UNAVAILABLE', 503, true)
}
