import { NextRequest } from 'next/server'
import { POST } from '@/app/api/tradefi/v1/follows/route'
import { verifySession } from '@/lib/auth/session'
import { POST as actionsPost } from '@/app/api/tradefi/v1/follows/[id]/actions/route'
import { confirmFollow, followAction, getFollows } from '@/lib/server/tradefi/follows'

jest.mock('@/lib/auth/session', () => ({ verifySession: jest.fn() }))
jest.mock('@/lib/server/tradefi/follows', () => ({ ...jest.requireActual('@/lib/server/tradefi/follows'), confirmFollow: jest.fn(), followAction: jest.fn(), getFollows: jest.fn() }))

describe('follow confirmation safety', () => {
  const body = { previewId: '14b5d7d5-4648-442d-bfc4-03b4b70b3d49', acceptedTermsVersion: 'paper-v1', channelRef: null }
  function request(cookie: string, csrf: string) {
    return new NextRequest('http://localhost/api/tradefi/v1/follows', { method: 'POST', headers: { cookie, 'x-csrf-token': csrf, 'Idempotency-Key': 'key', 'content-type': 'application/json' }, body: JSON.stringify(body) })
  }
  test('requires a verified session', async () => {
    jest.mocked(verifySession).mockResolvedValueOnce(null)
    expect((await POST(request('__csrf=x', 'x'))).status).toBe(401)
  })
  test('requires matching CSRF token', async () => {
    jest.mocked(verifySession).mockResolvedValueOnce({ userId: 'test-user', email: '', expiresAt: new Date(Date.now() + 100000) })
    expect((await POST(request('__csrf=x', 'y'))).status).toBe(403)
  })
  test('activates a follow through the controlled entry and returns 201', async () => {
    jest.mocked(verifySession).mockResolvedValueOnce({ userId: 'test-user', email: '', expiresAt: new Date(Date.now() + 100000) })
    jest.mocked(confirmFollow).mockResolvedValueOnce({ id: 'follow-1', version: 1, config: body, status: 'active', createdAt: new Date().toISOString(), residualQty: '0.00000000' })
    const response = await POST(request('__csrf=x', 'x'))
    expect(response.status).toBe(201)
    expect((await response.json()).data.id).toBe('follow-1')
    expect(jest.mocked(confirmFollow).mock.calls[0][0]).toBe('test-user')
  })
  test('maps confirmation rejection without fabricating success', async () => {
    jest.mocked(verifySession).mockResolvedValueOnce({ userId: 'test-user', email: '', expiresAt: new Date(Date.now() + 100000) })
    jest.mocked(confirmFollow).mockRejectedValueOnce(Object.assign(new Error('PREVIEW_NOT_FOUND'), { code: '23514' }))
    const response = await POST(request('__csrf=x', 'x'))
    expect(response.status).toBe(422)
  })
})


describe('follow actions response shape (6b)', () => {
  const fixture = { id: 'f1', version: 2, config: {}, status: 'paused', createdAt: new Date().toISOString(), residualQty: '0.00000000', strategyId: 's1', strategyName: 'S', revisionId: 'r1', openOrders: [], positionQty: '0.00000000', netPnl: '0.000000', fees: '0.000000', lastSignalAt: null, skipReason: null, authorReturnBps: null, followerReturnBps: null, reason: null }
  function actionRequest(key: string, body: unknown) {
    return new NextRequest('http://localhost/api/tradefi/v1/follows/f1/actions', { method: 'POST', headers: { cookie: '__csrf=x', 'x-csrf-token': 'x', 'Idempotency-Key': key, 'content-type': 'application/json' }, body: JSON.stringify(body) })
  }
  const context = { params: Promise.resolve({ id: 'f1' }) }
  test('returns the same field set as GET /follows/{id} on success', async () => {
    jest.mocked(verifySession).mockResolvedValueOnce({ userId: 'test-user', email: '', expiresAt: new Date(Date.now() + 100000) })
    jest.mocked(followAction).mockResolvedValueOnce({ result: { id: 'f1', version: 2, status: 'paused' }, pending: false })
    jest.mocked(getFollows).mockResolvedValueOnce([fixture])
    const response = await actionsPost(actionRequest('k1', { expectedVersion: 1, action: 'pause' }), context)
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body.data).toEqual(fixture)
    expect(Object.keys(body.data).sort()).toEqual(Object.keys(fixture).sort())
  })
  test('attaches the current snapshot on 202 pending', async () => {
    jest.mocked(verifySession).mockResolvedValueOnce({ userId: 'test-user', email: '', expiresAt: new Date(Date.now() + 100000) })
    jest.mocked(followAction).mockResolvedValueOnce({ result: { id: 'f1', version: 1, status: 'stopping' }, pending: true })
    jest.mocked(getFollows).mockResolvedValueOnce([{ ...fixture, status: 'stopping' }])
    const response = await actionsPost(actionRequest('k2', { expectedVersion: 1, action: 'stop', exit: 'keep' }), context)
    const body = await response.json()
    expect(response.status).toBe(202)
    expect(body.data).toEqual({ ...fixture, status: 'stopping' })
    expect(Object.keys(body.data).sort()).toEqual(Object.keys(fixture).sort())
  })
})
