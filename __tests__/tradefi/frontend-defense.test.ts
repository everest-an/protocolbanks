import { asArray } from '@/lib/tradefi/format'

describe('asArray frontend defense (R5)', () => {
  test('returns arrays unchanged (same reference)', () => {
    const items = [{ id: 1 }]
    expect(asArray(items)).toBe(items)
  })
  test('null and undefined become empty array', () => {
    expect(asArray(null)).toEqual([])
    expect(asArray(undefined)).toEqual([])
  })
  test('non-array junk becomes empty array instead of crashing .length/.map', () => {
    expect(asArray('nope' as never)).toEqual([])
    expect(asArray({ length: 3 } as never)).toEqual([])
  })
  test('empty array passes through', () => {
    expect(asArray([])).toEqual([])
  })
})
