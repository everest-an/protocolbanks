import { validateFollowConfig, followRequestHash } from '@/lib/server/tradefi/follows'

describe('follow configuration and idempotency', () => {
  const config = { revisionId: 'rev-1', budget: '1000.000000', symbol: 'BTC/USDT', maxOrder: '200.000000', maxPosition: '1000.000000', maxSlippageBps: 30, lossLimitBps: 1000, entry: 'next_signal' }
  test('accepts fixed contract sample without numeric coercion', () => {
    expect(validateFollowConfig(config)).toEqual(config)
  })
  test('rejects invalid amount, limits and extra fields', () => {
    expect(() => validateFollowConfig({ ...config, budget: '1e3' })).toThrow()
    expect(() => validateFollowConfig({ ...config, maxOrder: '1001.000000' })).toThrow()
    expect(() => validateFollowConfig({ ...config, ownerId: 'other' })).toThrow()
    expect(() => validateFollowConfig({ ...config, maxSlippageBps: -1 })).toThrow()
  })
  test('stable request digest is independent of property order and distinguishes bodies', () => {
    expect(followRequestHash({ b: 2, a: 1 })).toBe(followRequestHash({ a: 1, b: 2 }))
    expect(followRequestHash({ a: 1 })).not.toBe(followRequestHash({ a: 2 }))
  })
})
