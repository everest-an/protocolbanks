import { validateChannelRef } from '@/lib/server/tradefi/channels'
import { FollowError } from '@/lib/server/tradefi/follows'

const orig = process.env.TRADEFI_CHANNEL_WHITELIST
afterEach(() => {
  if (orig === undefined) delete process.env.TRADEFI_CHANNEL_WHITELIST
  else process.env.TRADEFI_CHANNEL_WHITELIST = orig
})

describe('channel whitelist validation (R2)', () => {
  test('null passes through unchanged', () => {
    process.env.TRADEFI_CHANNEL_WHITELIST = 'ch-alpha,ch-beta'
    expect(validateChannelRef(null)).toBeNull()
  })

  test('registered channel is accepted (trimmed env entries)', () => {
    process.env.TRADEFI_CHANNEL_WHITELIST = ' ch-alpha , ch-beta '
    expect(validateChannelRef('ch-alpha')).toBe('ch-alpha')
    expect(validateChannelRef('ch-beta')).toBe('ch-beta')
  })

  test('unknown channel raises CHANNEL_INVALID', () => {
    process.env.TRADEFI_CHANNEL_WHITELIST = 'ch-alpha'
    expect(() => validateChannelRef('ch-stranger')).toThrow(FollowError)
    try {
      validateChannelRef('ch-stranger')
    } catch (e) {
      expect((e as FollowError).code).toBe('CHANNEL_INVALID')
    }
  })

  test('fail closed: unset whitelist rejects every non-null ref', () => {
    delete process.env.TRADEFI_CHANNEL_WHITELIST
    expect(() => validateChannelRef('ch-alpha')).toThrow(FollowError)
  })

  test('fail closed: empty whitelist rejects every non-null ref', () => {
    process.env.TRADEFI_CHANNEL_WHITELIST = ' , '
    expect(() => validateChannelRef('ch-alpha')).toThrow(FollowError)
  })

  test('control characters rejected before whitelist lookup', () => {
    process.env.TRADEFI_CHANNEL_WHITELIST = 'ch-alpha'
    expect(() => validateChannelRef('ch-alpha\ninjected')).toThrow(FollowError)
  })
})
