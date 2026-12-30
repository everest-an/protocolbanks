import { parseDiscoveryQuery, mapStrategy } from '@/lib/server/tradefi/discovery'
import { publicLeaderId } from '@/lib/server/tradefi/public-id'

describe('public strategy discovery contract', () => {
  test('validates filters and pagination', () => {
    expect(parseDiscoveryQuery(new URLSearchParams('kind=rules&limit=10&sort=age'))).toMatchObject({ kind: 'rules', limit: 10, sort: 'age', window: '30d' })
    expect(() => parseDiscoveryQuery(new URLSearchParams('limit=51'))).toThrow()
    expect(() => parseDiscoveryQuery(new URLSearchParams('risk=unknown'))).toThrow()
    expect(() => parseDiscoveryQuery(new URLSearchParams('minDays=-1'))).toThrow()
  })
  test('returns unknown metrics as null, never fabricated zero', () => {
    const mapped = mapStrategy({ id: 's', name: 'S', kind: 'rules', author_id: 'internal-user-id', published_revision_id: 'r' })
    expect(mapped).toMatchObject({ id: 's', leaderId: publicLeaderId('internal-user-id'), revisionId: 'r', risk: null, source: null, startedAt: null, days: null, netReturnBps: null, maxDrawdownBps: null, updatedAt: null })
    expect(mapped.leaderId).toMatch(/^ldr_[0-9a-f]{20}$/)
    expect(JSON.stringify(mapped)).not.toContain('internal-user-id')
  })

  test('public leader ids are stable pseudonyms and reject raw ids', () => {
    expect(publicLeaderId('user-a')).toBe(publicLeaderId('user-a'))
    expect(publicLeaderId('user-a')).not.toBe(publicLeaderId('user-b'))
    expect(publicLeaderId('user-a')).not.toContain('user-a')
  })
})
