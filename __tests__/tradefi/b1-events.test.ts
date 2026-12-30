import { NextRequest } from 'next/server'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

describe('B1 telemetry without a verifiable consent mechanism', () => {
  it('rejects anonymous collection even when consent is claimed in the body', async () => {
    const request = new NextRequest('http://localhost/api/tradefi/v1/events', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'Idempotency-Key': 'event-key' },
      body: JSON.stringify({ eventId: 'event-1', event: 'detail_view', visitorId: 'visitor-1', source: 'direct', strategyVersion: null, occurredAtUtc: '2026-12-29T00:00:00Z', consent: true }),
    })
    const routePath = join(process.cwd(), 'app/api/tradefi/v1/events/route.ts')
    expect(existsSync(routePath)).toBe(true)
    const { POST } = await import('@/app/api/tradefi/v1/events/route')
    const response = await POST(request)
    expect(response.status).toBe(403)
    const result = await response.json()
    expect(result.error.code).toBe('CONSENT_REQUIRED')
  })
})
