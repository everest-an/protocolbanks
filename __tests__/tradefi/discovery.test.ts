import { parseDiscoveryQuery, mapStrategy } from '@/lib/server/tradefi/discovery'

describe('public strategy discovery contract', () => {
  test('validates filters and pagination', () => {
    expect(parseDiscoveryQuery(new URLSearchParams('kind=rules&limit=10&sort=age'))).toMatchObject({ kind: 'rules', limit: 10, sort: 'age', window: '30d' })
    expect(() => parseDiscoveryQuery(new URLSearchParams('limit=51'))).toThrow()
    expect(() => parseDiscoveryQuery(new URLSearchParams('risk=unknown'))).toThrow()
    expect(() => parseDiscoveryQuery(new URLSearchParams('minDays=-1'))).toThrow()
  })
  test('returns unknown metrics as null, never fabricated zero', () => {
    expect(mapStrategy({ id: 's', name: 'S', kind: 'rules', author_id: 'a', published_revision_id: 'r' })).toMatchObject({ id: 's', leaderId: 'a', revisionId: 'r', risk: null, source: null, startedAt: null, days: null, netReturnBps: null, maxDrawdownBps: null, updatedAt: null })
  })
})
