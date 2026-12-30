import { splitRevenue } from './calculations'

/** Offline simulation input. Sources must be unique across the complete replay. */
export type RevenueEntry = {
  source: string
  period: string // UTC accounting month, YYYY-MM
  currency: string
  author: string
  channel: string | null
  channelProof: string | null
  rule: string
  kind: 'receipt' | 'refund' | 'cost' | 'adjustment'
  status: 'received' | 'estimated' | 'pending'
  amount: bigint // integer minimum units; only adjustments may be signed
  costApproved?: boolean // simulated approval, not an authorization mechanism
}

type RevenueGroup = {
  period: string
  currency: string
  author: string
  channel: string | null
  rule: string
  gross: bigint
  refunds: bigint
  costs: bigint
  adjustments: bigint
}

/** Replays a complete, isolated simulation history; never creates real payables. */
export function calculateSimulatedRevenue(entries: readonly RevenueEntry[]) {
  const sources = new Map<string, string>()
  const groups = new Map<string, RevenueGroup>()
  const nonempty = (value: unknown): value is string => typeof value === 'string' && value.trim() === value && value.length > 0

  for (const e of entries) {
    if (!nonempty(e.source) || !nonempty(e.currency) || !nonempty(e.author) || !nonempty(e.rule) ||
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(e.period) ||
      !['receipt', 'refund', 'cost', 'adjustment'].includes(e.kind) ||
      !['received', 'estimated', 'pending'].includes(e.status) || typeof e.amount !== 'bigint' ||
      (e.kind !== 'adjustment' && e.amount < 0n) ||
      !((e.channel === null && e.channelProof === null) || (nonempty(e.channel) && nonempty(e.channelProof)))) {
      throw new Error('Invalid simulated revenue entry')
    }
    if (e.kind === 'cost' && e.costApproved !== true) throw new Error('Cost requires approval')
    if (e.kind !== 'cost' && e.costApproved !== undefined) throw new Error('Unexpected cost approval')
    const body = JSON.stringify([e.period, e.currency, e.author, e.channel, e.channelProof, e.rule, e.kind, e.status, e.amount.toString(), e.costApproved ?? null])
    const previous = sources.get(e.source)
    if (previous !== undefined) {
      if (previous !== body) throw new Error(`Source voucher conflict: ${e.source}`)
      continue
    }
    sources.set(e.source, body)
    if (e.status !== 'received') continue

    const key = JSON.stringify([e.period, e.currency, e.author, e.channel, e.rule])
    let group = groups.get(key)
    if (!group) {
      group = { period: e.period, currency: e.currency, author: e.author, channel: e.channel, rule: e.rule, gross: 0n, refunds: 0n, costs: 0n, adjustments: 0n }
      groups.set(key, group)
    }
    if (e.kind === 'receipt') group.gross += e.amount
    else if (e.kind === 'refund') group.refunds += e.amount
    else if (e.kind === 'cost') group.costs += e.amount
    else group.adjustments += e.amount
  }

  const carry = new Map<string, bigint>()
  return [...groups.values()].sort((a, b) => a.period.localeCompare(b.period)).map(group => {
    const key = JSON.stringify([group.currency, group.author, group.channel, group.rule])
    const carryIn = carry.get(key) ?? 0n
    const net = group.gross - group.refunds - group.costs + group.adjustments + carryIn
    const eligible = net > 0n ? net : 0n
    const carryOut = net < 0n ? net : 0n
    carry.set(key, carryOut)
    const split = splitRevenue(eligible, group.channel !== null)
    return { ...group, mode: 'simulation' as const, carryIn, net, eligible, carryOut, authorShare: split.author, channelShare: split.channel, platformShare: split.platform }
  })
}
