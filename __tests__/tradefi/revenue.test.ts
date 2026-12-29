import { calculateSimulatedRevenue, type RevenueEntry } from '@/lib/server/tradefi/revenue'

const base: RevenueEntry = {
  source: 'receipt-1', period: '2026-01', currency: 'USDT', author: 'author-1',
  channel: null, channelProof: null, rule: 'rule-1', kind: 'receipt', status: 'received', amount: 42000n,
}
const entry = (overrides: Partial<RevenueEntry>): RevenueEntry => ({ ...base, ...overrides })

describe('monthly simulated revenue', () => {
  test('counts only received receipts and deduplicates identical source vouchers', () => {
    const result = calculateSimulatedRevenue([
      base, { ...base }, entry({ source: 'estimate', status: 'estimated', amount: 999999n }),
      entry({ source: 'unpaid', status: 'pending', amount: 999999n }),
    ])
    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({ mode: 'simulation', period: '2026-01', gross: 42000n, eligible: 42000n, authorShare: 12600n, channelShare: 0n, platformShare: 29400n })
  })

  test('rejects a reused source with different content, even across periods or status', () => {
    expect(() => calculateSimulatedRevenue([base, entry({ amount: 1n })])).toThrow(/conflict/i)
    expect(() => calculateSimulatedRevenue([base, entry({ period: '2026-02' })])).toThrow(/conflict/i)
    expect(() => calculateSimulatedRevenue([base, entry({ status: 'pending' })])).toThrow(/conflict/i)
  })

  test('deducts refunds and costs once and applies signed adjustments', () => {
    const refund = entry({ source: 'refund', kind: 'refund', amount: 1000n })
    const result = calculateSimulatedRevenue([
      base, refund, refund, entry({ source: 'cost', kind: 'cost', amount: 500n, costApproved: true }),
      entry({ source: 'cost', kind: 'cost', amount: 500n, costApproved: true }),
      entry({ source: 'adjust-plus', kind: 'adjustment', amount: 200n }),
      entry({ source: 'adjust-minus', kind: 'adjustment', amount: -300n }),
    ])[0]
    expect(result).toMatchObject({ gross: 42000n, refunds: 1000n, costs: 500n, adjustments: -100n, eligible: 40400n, authorShare: 12120n, platformShare: 28280n })
  })

  test('carries negative net forward only to the same attribution and rule', () => {
    const rows = calculateSimulatedRevenue([
      entry({ source: 'a', kind: 'refund', amount: 100n }),
      entry({ source: 'b', period: '2026-02', amount: 60n }),
      entry({ source: 'c', period: '2026-03', amount: 100n }),
      entry({ source: 'd', period: '2026-02', author: 'other', amount: 100n }),
      entry({ source: 'e', period: '2026-02', rule: 'rule-2', amount: 100n }),
    ])
    const author = rows.filter(r => r.author === 'author-1' && r.rule === 'rule-1')
    expect(author.map(r => [r.period, r.eligible, r.carryOut, r.authorShare])).toEqual([
      ['2026-01', 0n, -100n, 0n], ['2026-02', 0n, -40n, 0n], ['2026-03', 60n, 0n, 18n],
    ])
    expect(rows.filter(r => r.author === 'other' || r.rule === 'rule-2').map(r => r.eligible)).toEqual([100n, 100n])
  })

  test('aggregates before flooring, keeps remainder at platform, and isolates channels', () => {
    const channel = { channel: 'partner', channelProof: 'proof-1' }
    const rows = calculateSimulatedRevenue([
      entry({ ...channel, source: 'a', amount: 5000n }), entry({ ...channel, source: 'b', amount: 5001n }),
      entry({ source: 'c', amount: 42000n }),
    ])
    expect(rows).toHaveLength(2)
    expect(rows.find(r => r.channel === 'partner')).toMatchObject({ eligible: 10001n, authorShare: 3000n, channelShare: 1500n, platformShare: 5501n })
    expect(rows.find(r => r.channel === null)).toMatchObject({ authorShare: 12600n, channelShare: 0n, platformShare: 29400n })
  })

  test('refuses costs without explicit approval', () => {
    expect(() => calculateSimulatedRevenue([entry({ kind: 'cost', amount: 1n })])).toThrow(/approv/i)
    expect(() => calculateSimulatedRevenue([entry({ kind: 'cost', amount: 1n, costApproved: false })])).toThrow(/approv/i)
  })

  test('aggregates fractional shares before flooring and isolates currency and channel carry', () => {
    const rows = calculateSimulatedRevenue([
      entry({ source: 'a', amount: 3n, channel: 'p', channelProof: 'proof' }),
      entry({ source: 'b', amount: 4n, channel: 'p', channelProof: 'proof' }),
      entry({ source: 'loss', amount: 100n, kind: 'refund' }),
      entry({ source: 'foreign', currency: 'EUR', period: '2026-02', amount: 100n }),
      entry({ source: 'partner', channel: 'p', channelProof: 'proof', period: '2026-02', amount: 100n }),
    ])
    expect(rows.find(r => r.period === '2026-01' && r.channel === 'p')).toMatchObject({ eligible: 7n, authorShare: 2n, channelShare: 1n, platformShare: 4n })
    expect(rows.filter(r => r.period === '2026-02').map(r => r.eligible)).toEqual([100n, 100n])
    expect(calculateSimulatedRevenue([...[
      entry({ source: 'later', period: '2026-03', amount: 150n }),
      entry({ source: 'earlier', kind: 'refund', amount: 100n }),
    ]])[1]).toMatchObject({ carryIn: -100n, eligible: 50n })
  })

  test('rejects invalid entries instead of assuming direct attribution or coercing units', () => {
    expect(() => calculateSimulatedRevenue([entry({ channel: 'partner', channelProof: null })])).toThrow()
    expect(() => calculateSimulatedRevenue([entry({ channel: null, channelProof: 'proof' })])).toThrow()
    expect(() => calculateSimulatedRevenue([entry({ amount: -1n })])).toThrow()
    expect(() => calculateSimulatedRevenue([entry({ period: '2026-13' })])).toThrow()
    expect(() => calculateSimulatedRevenue([entry({ source: '' })])).toThrow()
  })
})
