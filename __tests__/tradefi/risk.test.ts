import { orderDelta, lossLimitHit } from '@/lib/server/tradefi/risk'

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

describe('lossLimitHit (R3)', () => {
  const B = 1000_000000n
  test('floor loss exactly at limit triggers', () => {
    // loss = 50.000000/1000.000000 = 500 bps exactly
    expect(lossLimitHit(B, B - 50_000000n, 500)).toBe(true)
  })
  test('loss below limit does not trigger', () => {
    expect(lossLimitHit(B, B - 49_999999n, 500)).toBe(false)
  })
  test('no loss or profit never triggers', () => {
    expect(lossLimitHit(B, B, 1)).toBe(false)
    expect(lossLimitHit(B, B + 1n, 1)).toBe(false)
  })
  test('deeper loss triggers', () => {
    expect(lossLimitHit(B, 400_000000n, 5000)).toBe(true)
  })
})
