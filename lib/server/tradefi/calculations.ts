export function parseUnits(value: string, decimals: number): bigint {
  if (!Number.isInteger(decimals) || decimals < 0) throw new Error('Invalid precision')
  const match = /^(0|[1-9]\d*)(?:\.(\d+))?$/.exec(value)
  if (!match || (match[2]?.length ?? 0) > decimals) throw new Error('Invalid amount')
  return BigInt(match[1]) * 10n ** BigInt(decimals) + BigInt((match[2] ?? '').padEnd(decimals, '0') || '0')
}

export function formatUnits(value: bigint, decimals: number): string {
  if (!Number.isInteger(decimals) || decimals < 0) throw new Error('Invalid precision')
  const sign = value < 0n ? '-' : ''
  const absolute = value < 0n ? -value : value
  if (decimals === 0) return sign + absolute.toString()
  const factor = 10n ** BigInt(decimals)
  return `${sign}${absolute / factor}.${(absolute % factor).toString().padStart(decimals, '0')}`
}

function validateBps(bps: number): void {
  if (!Number.isInteger(bps) || bps < 0 || bps > 10000) throw new Error('Invalid basis points')
}

export function tradeFee(price: bigint, quantity: bigint, bps: number): bigint {
  validateBps(bps)
  if (price < 0n || quantity < 0n) throw new Error('Invalid trade')
  return price * quantity * BigInt(bps) / 100000000n / 10000n
}

export function targetQuantity(equity: bigint, bps: number, price: bigint): bigint {
  validateBps(bps)
  if (equity < 0n || price <= 0n) throw new Error('Invalid equity or price')
  return equity * BigInt(bps) * 100000000n / (10000n * price)
}

export function splitRevenue(eligible: bigint, hasChannel: boolean): { author: bigint; channel: bigint; platform: bigint } {
  if (eligible < 0n) throw new Error('Negative eligible revenue')
  const author = eligible * 3000n / 10000n
  const channel = hasChannel ? eligible * 1500n / 10000n : 0n
  return { author, channel, platform: eligible - author - channel }
}
