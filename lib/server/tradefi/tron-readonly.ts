export type TronReadonlyNetwork = 'tron' | 'tron-nile'

export interface TronReadonlyBinding {
  address: string
  network: TronReadonlyNetwork
  token: {
    symbol: string
    contract: string
    decimals: 6
  }
}

export interface TronReadonlySnapshotInput {
  binding: TronReadonlyBinding
  sourceNetwork: TronReadonlyNetwork
  account: {
    address?: unknown
    trc20?: Array<{
      token_info?: { address?: unknown; symbol?: unknown; decimals?: unknown }
      balance?: unknown
    }>
  }
  block: { block_header?: { raw_data?: { number?: unknown; timestamp?: unknown } } }
}

export interface TronReadonlySnapshot {
  address: string
  network: TronReadonlyNetwork
  token: string
  balance: string
  balanceUnits: string
  decimals: 6
  blockHeight: number
  asOf: string
}

function requireString(value: unknown, label: string): string {
  if (typeof value !== 'string' || !value) throw new Error(`${label} is invalid`)
  return value
}

function requireIntegerString(value: unknown, label: string): string {
  const text = requireString(value, label)
  if (!/^\d+$/.test(text)) throw new Error(`${label} must be a six-decimal integer`)
  return text
}

function formatSixDecimals(units: string): string {
  const whole = units.slice(0, -6) || '0'
  const fraction = units.slice(-6).padStart(6, '0')
  return `${whole}.${fraction}`
}

// Server-only trust boundary: binding comes from the authenticated principal's verified
// ownership record and server token configuration. sourceNetwork comes from the
// selected trusted adapter, never from a request body or from the provider response.
// This parser cannot prove ownership, chain identity, provider honesty, or that the
// account and block came from the same block; the adapter must establish those facts.
export function parseTronReadonlySnapshot(input: TronReadonlySnapshotInput): TronReadonlySnapshot {
  const { binding, account, block, sourceNetwork } = input
  requireString(binding.address, 'address')
  requireString(binding.token.contract, 'token contract')
  requireString(binding.token.symbol, 'token symbol')
  if (binding.token.decimals !== 6) throw new Error('token binding mismatch')
  if (!['tron', 'tron-nile'].includes(binding.network) || sourceNetwork !== binding.network) throw new Error('network mismatch')
  if (account.address !== binding.address) throw new Error('address mismatch')

  const matches = account['trc20']?.filter(entry => entry.token_info?.address === binding.token.contract)
  if (!matches || matches.length !== 1) throw new Error('bound token not found or ambiguous')
  const token = matches[0]
  if (token.token_info?.symbol !== binding.token.symbol || token.token_info?.decimals !== 6) {
    throw new Error('token binding mismatch')
  }

  const balanceUnits = requireIntegerString(token.balance, 'balance')
  const blockHeight = block.block_header?.raw_data?.number
  if (!Number.isSafeInteger(blockHeight) || (blockHeight as number) < 0) throw new Error('block height is invalid')
  const timestamp = block.block_header?.raw_data?.timestamp
  if (!Number.isSafeInteger(timestamp) || (timestamp as number) < 0) throw new Error('timestamp is invalid')

  return {
    address: binding.address,
    network: binding.network,
    token: binding.token.symbol,
    balance: formatSixDecimals(balanceUnits),
    balanceUnits,
    decimals: 6,
    blockHeight: blockHeight as number,
    asOf: new Date(timestamp as number).toISOString(),
  }
}
