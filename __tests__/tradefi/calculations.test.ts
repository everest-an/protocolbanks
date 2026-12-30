import { parseUnits, formatUnits, tradeFee, targetQuantity, splitRevenue } from '@/lib/server/tradefi/calculations'

describe('TradeFi exact calculations', () => {
  test('parses and formats fixed precision without floating point', () => {
    expect(parseUnits('1009.958000', 6)).toBe(1009958000n)
    expect(formatUnits(1009958000n, 6)).toBe('1009.958000')
    expect(formatUnits(-1n, 6)).toBe('-0.000001')
    expect(() => parseUnits('0.0000001', 6)).toThrow()
    expect(() => parseUnits('1e3', 6)).toThrow()
  })

  test('replays the fixed buy and sell fees, including a loss and partial fill', () => {
    const buy = tradeFee(100000n * 1000000n, 100000n, 2)
    const sell = tradeFee(110000n * 1000000n, 100000n, 2)
    expect(buy).toBe(20000n)
    expect(sell).toBe(22000n)
    expect(1000_000000n - 100_000000n - buy + 110_000000n - sell).toBe(1009_958000n)
    expect(1000_000000n - 100_000000n - buy + 90_000000n - tradeFee(90000_000000n, 100000n, 2)).toBe(989_962000n)
    expect(tradeFee(100000_000000n, 40000n, 2)).toBe(8000n)
    expect(tradeFee(1_000000n, 1n, 2)).toBe(0n)
    expect(tradeFee(1_000000n, 250000n, 2) * 2n).toBe(0n)
    expect(tradeFee(1_000000n, 500000n, 2)).toBe(1n)
    expect(() => tradeFee(1_000000n, 100000000n, 10001)).toThrow()
  })

  test('calculates target BTC units by flooring and rejects invalid values', () => {
    expect(targetQuantity(1000_000000n, 1000, 100000_000000n)).toBe(100000n)
    expect(targetQuantity(1000_000000n, 0, 100000_000000n)).toBe(0n)
    expect(() => targetQuantity(1n, 10001, 1n)).toThrow()
    expect(() => targetQuantity(1n, 1, 0n)).toThrow()
  })

  test('splits only positive eligible units, floors independently and assigns remainder to platform', () => {
    expect(splitRevenue(42000n, true)).toEqual({ author: 12600n, channel: 6300n, platform: 23100n })
    expect(splitRevenue(42000n, false)).toEqual({ author: 12600n, channel: 0n, platform: 29400n })
    expect(splitRevenue(10001n, true)).toEqual({ author: 3000n, channel: 1500n, platform: 5501n })
    expect(() => splitRevenue(-1n, true)).toThrow()
  })
})
