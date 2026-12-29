import { NextRequest } from 'next/server'
import { verifySession } from '@/lib/auth/session'
import { GET as portfolio } from '@/app/api/tradefi/v1/portfolio/route'
import { GET as orders } from '@/app/api/tradefi/v1/orders/route'
import { GET as fills } from '@/app/api/tradefi/v1/fills/route'
import { GET as ledger } from '@/app/api/tradefi/v1/ledger/route'

jest.mock('@/lib/auth/session', () => ({ verifySession: jest.fn() }))

const handlers = { portfolio, orders, fills, ledger }
describe.each(Object.entries(handlers))('%s paper query', (path, handler) => {
  test('rejects unauthenticated access', async () => {
    jest.mocked(verifySession).mockResolvedValueOnce(null)
    const response = await handler(new NextRequest(`http://localhost/api/tradefi/v1/${path}`))
    expect(response.status).toBe(401)
  })
  test('reads the authoritative sources and fails unavailable, never fabricates data', async () => {
    jest.mocked(verifySession).mockResolvedValueOnce({ userId: 'user-a', email: '', expiresAt: new Date(Date.now() + 100000) })
    const response = await handler(new NextRequest(`http://localhost/api/tradefi/v1/${path}`))
    expect(response.status).toBe(503)
    expect((await response.json()).error.code).toBe('DATABASE_UNAVAILABLE')
  })
})
