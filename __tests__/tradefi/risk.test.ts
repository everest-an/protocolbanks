import { orderDelta } from '@/lib/server/tradefi/risk'

describe('paper order risk', () => {
  const base = { equity: 1000_000000n, targetBps: 1000, price: 100000_000000n, position: 0n, pendingNet: 0n, available: 1000_000000n, maxOrder: 200_000000n, maxPosition: 1000_000000n, feeBps: 2, lossLimitReached: false, paused: false, slippageBps: 0, maxSlippageBps: 30 }

  test('calculates next signal target and subtracts pending quantity', () => {
    expect(orderDelta(base)).toEqual({ side: 'buy', quantity: 100000n })
    expect(orderDelta({ ...base, pendingNet: 40000n })).toEqual({ side: 'buy', quantity: 60000n })
  })
  test('never opens risk when paused or loss limit is hit', () => {
    expect(orderDelta({ ...base, paused: true })).toEqual({ side: 'skip', reason: 'paused' })
    expect(orderDelta({ ...base, lossLimitReached: true })).toEqual({ side: 'skip', reason: 'loss_limit' })
  })
  test('allows reduction despite risk limit and closes all available position', () => {
    expect(orderDelta({ ...base, targetBps: 0, position: 100000n, pendingNet: -40000n, lossLimitReached: true })).toEqual({ side: 'sell', quantity: 60000n })
  })
  test('does not issue a conflicting sell while a buy is pending', () => {
    expect(orderDelta({ ...base, targetBps: 0, position: 100000n, pendingNet: 40000n })).toEqual({ side: 'skip', reason: 'pending_order' })
    expect(orderDelta({ ...base, position: 100000n, pendingNet: -40000n })).toEqual({ side: 'skip', reason: 'pending_order' })
  })
  test('rejects excess order, position, slippage and fee-inclusive cash', () => {
    expect(orderDelta({ ...base, maxOrder: 99_000000n })).toEqual({ side: 'skip', reason: 'max_order' })
    expect(orderDelta({ ...base, maxPosition: 99_000000n })).toEqual({ side: 'skip', reason: 'max_position' })
    expect(orderDelta({ ...base, slippageBps: 31 })).toEqual({ side: 'skip', reason: 'slippage' })
    expect(orderDelta({ ...base, available: 100_000000n })).toEqual({ side: 'skip', reason: 'insufficient_budget' })
  })
})
