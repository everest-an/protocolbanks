import { isOpsSubject, validateReversalInput } from '@/lib/server/tradefi/reversals'
import { FollowError } from '@/lib/server/tradefi/follows'

const origOps = process.env.TRADEFI_OPS_USERS
afterEach(() => {
  if (origOps === undefined) delete process.env.TRADEFI_OPS_USERS
  else process.env.TRADEFI_OPS_USERS = origOps
})

const valuation = { target: 'valuation' as const, fillId: 1, asset: 'BTC' as const, usdUnitsDelta: -1000, reason: 'rate overstated' }
const chain = { target: 'chain_tx' as const, txid: 'tx-1', field: 'fee_usd_units' as const, unitsDelta: -500, reason: 'gas overstated' }

describe('reversal input validation (R4)', () => {
  test('valid inputs pass', () => {
    expect(() => validateReversalInput(valuation)).not.toThrow()
    expect(() => validateReversalInput(chain)).not.toThrow()
  })
  test('zero or non-integer delta rejected', () => {
    expect(() => validateReversalInput({ ...valuation, usdUnitsDelta: 0 })).toThrow(FollowError)
    expect(() => validateReversalInput({ ...chain, unitsDelta: 1.5 })).toThrow(FollowError)
  })
  test('empty reason rejected', () => {
    expect(() => validateReversalInput({ ...valuation, reason: '  ' })).toThrow(FollowError)
  })
  test('valuation asset restricted', () => {
    expect(() => validateReversalInput({ ...valuation, asset: 'SOL' as never })).toThrow(FollowError)
  })
  test('chain field whitelisted (no arbitrary SQL identifier)', () => {
    expect(() => validateReversalInput({ ...chain, field: 'txid; DROP TABLE x' as never })).toThrow(FollowError)
  })
  test('corrected rate must come paired with source', () => {
    expect(() => validateReversalInput({ ...valuation, correctedRate: 100000 })).toThrow(FollowError)
    expect(() => validateReversalInput({ ...valuation, correctedRate: 100000, correctedRateSource: 'sim_quote' })).not.toThrow()
  })
})

describe('ops subject gate (R4)', () => {
  test('fail closed when unset', () => {
    delete process.env.TRADEFI_OPS_USERS
    expect(isOpsSubject('user-a-local')).toBe(false)
  })
  test('listed subject allowed, others denied', () => {
    process.env.TRADEFI_OPS_USERS = 'user-a-local, ops-2 '
    expect(isOpsSubject('user-a-local')).toBe(true)
    expect(isOpsSubject('ops-2')).toBe(true)
    expect(isOpsSubject('user-b-local')).toBe(false)
  })
})
