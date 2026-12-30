import { applyFill, transitionOrder } from '@/lib/server/tradefi/order-state'

describe('paper order state', () => {
  test('applies partial and final fills without exceeding order quantity', () => {
    const first = applyFill({ quantity: 100000n, filled: 0n, status: 'open' }, 40000n)
    expect(first).toEqual({ quantity: 100000n, filled: 40000n, status: 'partial' })
    expect(applyFill(first, 60000n)).toEqual({ quantity: 100000n, filled: 100000n, status: 'filled' })
    expect(() => applyFill(first, 60001n)).toThrow()
  })
  test('allows late fills after cancel or unknown, not rejected or already filled', () => {
    expect(applyFill({ quantity: 100n, filled: 0n, status: 'cancelled' }, 40n).status).toBe('cancelled')
    expect(applyFill({ quantity: 100n, filled: 0n, status: 'unknown' }, 40n).status).toBe('unknown')
    expect(applyFill({ quantity: 100n, filled: 0n, status: 'unknown' }, 100n).status).toBe('filled')
    expect(() => applyFill({ quantity: 100n, filled: 0n, status: 'rejected' }, 1n)).toThrow()
    expect(() => applyFill({ quantity: 100n, filled: 100n, status: 'filled' }, 1n)).toThrow()
  })
  test('does not allow status transitions that imply an unsupported fill count', () => {
    expect(() => applyFill({ quantity: 100n, filled: 0n, status: 'open' }, 0n)).toThrow()
    expect(() => applyFill({ quantity: 100n, filled: -1n, status: 'open' }, 1n)).toThrow()
  })
  test('rejects invalid transitions and keeps unknown reconcilable', () => {
    expect(transitionOrder('open', 'unknown')).toBe('unknown')
    expect(transitionOrder('unknown', 'open')).toBe('open')
    expect(transitionOrder('partial', 'cancelled')).toBe('cancelled')
    expect(() => transitionOrder('filled', 'open')).toThrow()
    expect(() => transitionOrder('cancelled', 'open')).toThrow()
  })
})
