import { parseTronReadonlySnapshot } from '@/lib/server/tradefi/tron-readonly'

describe('parseTronReadonlySnapshot', () => {
  const bound = {
    address: 'TQm6fJbYk5xP2hW9sR7vN3cD8eL4aK1zU',
    network: 'tron-nile' as const,
    token: {
      symbol: 'USDT',
      contract: 'TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf',
      decimals: 6 as const,
    },
  }

  it('parses a bound TRON token snapshot without network or key access', () => {
    const result = parseTronReadonlySnapshot({
      binding: bound,
      sourceNetwork: 'tron-nile',
      account: {
        address: bound.address,
        trc20: [{
          token_info: { address: bound.token.contract, symbol: bound.token.symbol, decimals: 6 },
          balance: '123456789',
        }],
      },
      block: { block_header: { raw_data: { number: 9876543, timestamp: 1735689600123 } } },
    })

    expect(result).toEqual({
      address: bound.address,
      network: 'tron-nile',
      token: 'USDT',
      balance: '123.456789',
      balanceUnits: '123456789',
      decimals: 6,
      blockHeight: 9876543,
      asOf: '2025-01-01T00:00:00.123Z',
    })
  })

  it('rejects an upstream response that does not match the server-side binding', () => {
    expect(() => parseTronReadonlySnapshot({
      binding: bound,
      sourceNetwork: 'tron-nile',
      account: {
        address: 'TWrongAddress',
        trc20: [{
          token_info: { address: bound.token.contract, symbol: bound.token.symbol, decimals: 6 },
          balance: '1',
        }],
      },
      block: { block_header: { raw_data: { number: 1, timestamp: 1735689600000 } } },
    })).toThrow('address mismatch')
  })

  it('rejects a snapshot from a different network', () => {
    expect(() => parseTronReadonlySnapshot({
      binding: bound,
      sourceNetwork: 'tron',
      account: { address: bound.address, trc20: [{ token_info: { address: bound.token.contract, symbol: 'USDT', decimals: 6 }, balance: '0' }] },
      block: { block_header: { raw_data: { number: 1, timestamp: 1735689600000 } } },
    })).toThrow('network mismatch')
  })

  it('rejects a duplicate token record and missing data instead of assuming zero', () => {
    const entry = { token_info: { address: bound.token.contract, symbol: 'USDT', decimals: 6 }, balance: '0' }
    const block = { block_header: { raw_data: { number: 1, timestamp: 1735689600000 } } }
    for (const trc20 of [[], [entry, entry]]) {
      expect(() => parseTronReadonlySnapshot({ binding: bound, sourceNetwork: 'tron-nile', account: { address: bound.address, trc20 }, block })).toThrow()
    }
  })

  it('preserves large integer precision and six decimal places', () => {
    const snapshot = parseTronReadonlySnapshot({
      binding: bound, sourceNetwork: 'tron-nile',
      account: { address: bound.address, trc20: [{ token_info: { address: bound.token.contract, symbol: 'USDT', decimals: 6 }, balance: '9007199254740993123456' }] },
      block: { block_header: { raw_data: { number: 0, timestamp: 1735689600000 } } },
    })
    expect(snapshot.balance).toBe('9007199254740993.123456')
  })

  it('rejects wrong token metadata, missing or invalid block context', () => {
    const token_info = { address: bound.token.contract, symbol: 'USDT', decimals: 6 }
    const account = { address: bound.address, trc20: [{ token_info, balance: '0' }] }
    const block = { block_header: { raw_data: { number: 1, timestamp: 1735689600000 } } }
    expect(() => parseTronReadonlySnapshot({ binding: bound, sourceNetwork: 'tron-nile', account: { ...account, trc20: [{ token_info: { ...token_info, decimals: 18 }, balance: '0' }] }, block })).toThrow()
    expect(() => parseTronReadonlySnapshot({ binding: bound, sourceNetwork: 'tron-nile', account: { ...account, trc20: [{ token_info: { ...token_info, address: 'other' }, balance: '0' }] }, block })).toThrow()
    for (const raw_data of [{ number: -1, timestamp: 1735689600000 }, { number: 1, timestamp: -1 }, { number: 1.5, timestamp: 1735689600000 }, { number: 1, timestamp: NaN }]) {
      expect(() => parseTronReadonlySnapshot({ binding: bound, sourceNetwork: 'tron-nile', account, block: { block_header: { raw_data } } })).toThrow()
    }
  })

  it('rejects non-integer token balances', () => {
    expect(() => parseTronReadonlySnapshot({
      binding: bound,
      sourceNetwork: 'tron-nile',
      account: {
        address: bound.address,
        trc20: [{
          token_info: { address: bound.token.contract, symbol: bound.token.symbol, decimals: 6 },
          balance: '1.2',
        }],
      },
      block: { block_header: { raw_data: { number: 1, timestamp: 1735689600000 } } },
    })).toThrow('six-decimal integer')
  })
})
