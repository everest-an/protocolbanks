import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'

// Collection stays closed until consent can be verified server-side.
export async function POST() {
  return NextResponse.json({
    error: { code: 'CONSENT_REQUIRED', message: 'Telemetry consent cannot be verified', retryable: false },
    requestId: randomUUID(),
  }, { status: 403, headers: { 'Cache-Control': 'no-store' } })
}
