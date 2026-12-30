import { createHash, randomUUID } from 'node:crypto'
import type { PoolClient } from 'pg'
import { z } from 'zod'
import { parseUnits, formatUnits } from './calculations'
import { validateChannelRef } from './channels'
import { getTradefiPool } from './db'

const amount = z.string().regex(/^(0|[1-9]\d*)\.\d{6}$/)
const schema = z.object({ revisionId: z.string().min(1).max(100), budget: amount, symbol: z.literal('BTC/USDT'), maxOrder: amount, maxPosition: amount, maxSlippageBps: z.number().int().min(0).max(10000), lossLimitBps: z.number().int().min(1).max(10000), entry: z.literal('next_signal') }).strict()
export type FollowConfig = z.infer<typeof schema>
export function validateFollowConfig(input: unknown): FollowConfig {
  const config = schema.parse(input)
  const budget = parseUnits(config.budget, 6), order = parseUnits(config.maxOrder, 6), position = parseUnits(config.maxPosition, 6)
  if (budget <= 0n || order <= 0n || position <= 0n || order > budget || position > budget) throw new Error('INVALID_CONFIG')
  return config
}
export function followRequestHash(input: unknown): string {
  const canonical = (value: unknown): unknown => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, canonical(v)])) : value
  return createHash('sha256').update(JSON.stringify(canonical(input))).digest('hex')
}
export function pool() {
  try {
    return getTradefiPool('follows')
  } catch {
    throw new Error('DATABASE_UNAVAILABLE')
  }
}
export class FollowError extends Error { constructor(public code: string) { super(code) } }
export async function transaction<T>(fn: (client: PoolClient) => Promise<T>) {
  const c = await pool().connect()
  try { await c.query('BEGIN'); const value = await fn(c); await c.query('COMMIT'); return value } catch (error) { await c.query('ROLLBACK'); throw error } finally { c.release() }
}
async function idempotent<T>(c: PoolClient, owner: string, route: string, key: string, body: unknown, fn: () => Promise<T>): Promise<T> {
  const digest = followRequestHash(body)
  await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [JSON.stringify([owner, route, key])])
  const previous = await c.query('SELECT digest,response FROM tradefi_follow_requests WHERE owner_id=$1 AND route=$2 AND key=$3', [owner, route, key])
  if (previous.rowCount) { if (previous.rows[0].digest !== digest) throw new FollowError('IDEMPOTENCY_CONFLICT'); return previous.rows[0].response as T }
  const result = await fn()
  await c.query('INSERT INTO tradefi_follow_requests(owner_id,route,key,digest,response) VALUES ($1,$2,$3,$4,$5::jsonb)', [owner, route, key, digest, JSON.stringify(result)])
  return result
}
export async function subject(c: PoolClient, owner: string) { await c.query("SELECT set_config('tradefi.subject',$1,true)", [owner]) }
export const STARTING_PAPER_BUDGET = '1000.000000'
export async function ensurePaperBudgetAccount(c: PoolClient, owner: string) {
  await subject(c, owner)
  // Paper account is provisioned once per authenticated user, then only the
  // trusted budget functions move reservations; no top-up endpoint exists.
  await c.query(
    'INSERT INTO tradefi_budget.accounts(owner_id,cash) VALUES ($1,$2::numeric) ON CONFLICT (owner_id) DO NOTHING',
    [owner, STARTING_PAPER_BUDGET],
  )
}
export async function previewFollow(owner: string, key: string, config: FollowConfig) {
  return transaction(c => idempotent(c, owner, 'preview', key, config, async () => {
    const strategy = await c.query("SELECT id,name FROM tradefi_b1_strategies WHERE status='published' AND published_revision_id::text=$1", [config.revisionId])
    if (!strategy.rowCount) throw new FollowError('STRATEGY_NOT_FOUND')
    await ensurePaperBudgetAccount(c, owner)
    const account = await c.query('SELECT available_cash FROM tradefi_budget.portfolio()')
    if (!account.rowCount) throw new FollowError('ACCOUNT_NOT_FOUND')
    if (parseUnits(account.rows[0].available_cash.includes('.') ? account.rows[0].available_cash.padEnd(account.rows[0].available_cash.indexOf('.') + 7, '0') : account.rows[0].available_cash + '.000000', 6) < parseUnits(config.budget, 6)) throw new FollowError('BUDGET_EXCEEDED')
    const id = randomUUID(), expires = new Date(Date.now() + 5 * 60 * 1000).toISOString()
    await c.query('INSERT INTO tradefi_follow_previews(id,owner_id,config,strategy_id,strategy_name,available_at_preview,terms_version,expires_at) VALUES ($1,$2,$3::jsonb,$4,$5,$6,$7,$8)', [id, owner, JSON.stringify(config), strategy.rows[0].id, strategy.rows[0].name, account.rows[0].available_cash, 'paper-v1', expires])
    return { previewId: id, expiresAt: expires, config, termsVersion: 'paper-v1', feeBps: 2, estimatedMaxOrderFee: formatUnits(parseUnits(config.maxOrder, 6) * 2n / 10000n, 6) }
  }))
}

export async function confirmFollow(owner: string, key: string, input: { previewId: string; acceptedTermsVersion: string; channelRef: string | null }) {
  const channelRef = validateChannelRef(input.channelRef)
  return transaction(c => idempotent(c, owner, 'confirm', key, input, async () => {
    const preview = await c.query('SELECT * FROM tradefi_follow_previews WHERE id::text=$1 AND owner_id=$2 FOR UPDATE', [input.previewId, owner])
    if (!preview.rowCount) throw new FollowError('PREVIEW_NOT_FOUND')
    const row = preview.rows[0]
    if (row.consumed || row.expires_at <= new Date() || row.terms_version !== input.acceptedTermsVersion) throw new FollowError('PREVIEW_INVALID')
    await subject(c, owner)
    await c.query('SELECT owner_id FROM tradefi_budget.accounts WHERE owner_id=$1 FOR UPDATE', [owner])
    const account = await c.query('SELECT available_cash, available_cash = $1::numeric AS unchanged FROM tradefi_budget.portfolio()', [row.available_at_preview])
    if (!account.rowCount || !account.rows[0].unchanged) throw new FollowError('PREVIEW_STALE')
    const config = validateFollowConfig(row.config), id = randomUUID()
    const strategy = await c.query("SELECT id FROM tradefi_b1_strategies WHERE id=$1 AND status='published' AND published_revision_id::text=$2 FOR SHARE", [row.strategy_id, config.revisionId])
    if (!strategy.rowCount) throw new FollowError('PREVIEW_STALE')
    await c.query('SELECT tradefi_budget.reserve($1,$2,$3,$4,$5)', [id, row.strategy_id, config.revisionId, row.strategy_name, config.budget])
    await c.query('INSERT INTO tradefi_follow_details(follow_id,config) VALUES ($1,$2::jsonb)', [id, JSON.stringify(config)])
    if (channelRef !== null) await c.query('UPDATE tradefi_budget.follows SET channel_ref=$2 WHERE id=$1', [id, channelRef])
    // Provision the follow's paper sim account: the old account table stays the sole balance
    // authority; budget units move into it once, orders/fills later go through paper_sim.http_*.
    await c.query('INSERT INTO paper_ledger.accounts(id,owner_id,usdt_units,btc_units) VALUES ($1,$2,$3,0) ON CONFLICT (id) DO NOTHING', ['paper:' + id, owner, parseUnits(config.budget, 6)])
    await c.query('UPDATE tradefi_follow_previews SET consumed=true WHERE id=$1', [input.previewId])
    const created = await c.query('SELECT created_at FROM tradefi_budget.follows WHERE id=$1', [id])
    return { id, version: 1, config, status: 'active', createdAt: created.rows[0].created_at.toISOString(), residualQty: '0.00000000' }
  }))
}
export type FollowActionInput = { expectedVersion: number; action: 'pause' | 'resume' | 'stop'; exit?: 'keep' | 'close' }
export type FollowActionResult = { id: string; version: number; status: string; exit?: 'keep' | 'close'; pending?: boolean; closedQty?: string }

// Follow lifecycle: active→paused→active; active/paused→stopping→stopped; stopped is final.
// pause cancels unfilled opening orders and keeps the position; resume only accepts new
// signals again (execution-engine gates on status='active'); stop keep retains the paper
// account (aggregated into the owner's portfolio positions), stop close sells the whole
// position through the ONLY controlled entry at the trusted mark tick. 202 when unfilled
// orders exist (the instant-fill sim engine produces none).
export async function followAction(owner: string, followId: string, key: string, input: FollowActionInput): Promise<{ result: FollowActionResult; pending: boolean }> {
  return transaction(c => idempotent(c, owner, `action:${followId}`, key, input, async () => {
    await subject(c, owner)
    const row = await c.query('SELECT * FROM tradefi_budget.follows WHERE id=$1 AND owner_id=$2 FOR UPDATE', [followId, owner])
    if (!row.rowCount) throw new FollowError('FOLLOW_NOT_FOUND')
    const follow = row.rows[0]
    if (Number(follow.version) !== input.expectedVersion) throw new FollowError('VERSION_CONFLICT')
    const accountId = 'paper:' + followId
    const status = String(follow.status)
    if (input.action === 'pause') {
      if (status !== 'active') throw status === 'stopped' ? new FollowError('STOPPED_FINAL') : new FollowError('ACTION_INVALID')
      const open = await c.query('SELECT count(*) AS n FROM paper_sim.orders WHERE account_id=$1 AND filled<quantity', [accountId])
      const pending = Number(open.rows[0].n) > 0
      if (!pending) await c.query("UPDATE tradefi_budget.follows SET status='paused', version=version+1 WHERE id=$1", [followId])
      return { result: { id: followId, version: Number(follow.version) + (pending ? 0 : 1), status: pending ? 'active' : 'paused' }, pending }
    }
    if (input.action === 'resume') {
      if (status === 'stopped') throw new FollowError('STOPPED_FINAL')
      if (status !== 'paused') throw new FollowError('ACTION_INVALID')
      await c.query("UPDATE tradefi_budget.follows SET status='active', version=version+1 WHERE id=$1", [followId])
      return { result: { id: followId, version: Number(follow.version) + 1, status: 'active' }, pending: false }
    }
    if (status !== 'active' && status !== 'paused') throw status === 'stopped' ? new FollowError('STOPPED_FINAL') : new FollowError('ACTION_INVALID')
    const open = await c.query('SELECT count(*) AS n FROM paper_sim.orders WHERE account_id=$1 AND filled<quantity', [accountId])
    const pending = Number(open.rows[0].n) > 0
    if (pending) return { result: { id: followId, version: Number(follow.version), status: 'stopping', exit: input.exit, pending: true }, pending: true }
    await c.query("UPDATE tradefi_budget.follows SET status='stopping', version=version+1 WHERE id=$1", [followId])
    let closedQty = '0.00000000'
    if (input.exit === 'close') {
      const acct = await c.query('SELECT usdt_units, btc_units FROM paper_ledger.accounts WHERE id=$1 FOR UPDATE', [accountId])
      if (!acct.rowCount) throw new Error('ACCOUNT_MISSING')
      const btc = BigInt(acct.rows[0].btc_units)
      if (btc > 0n) {
        const tick = await c.query('SELECT price_units FROM paper_sim.market_ticks ORDER BY id DESC LIMIT 1')
        if (!tick.rowCount) throw new Error('MARKET_UNAVAILABLE')
        const price = BigInt(tick.rows[0].price_units)
        const quoteId = `q:stop:${price}`
        const hasQuote = await c.query('SELECT 1 FROM paper_sim.quotes WHERE id=$1', [quoteId])
        if (!hasQuote.rowCount) await c.query('SELECT paper_sim.register_quote($1,$2,$3,clock_timestamp())', [quoteId, price, 'sim-engine'])
        const orderId = `o:${followId}:stop`
        const hasOrder = await c.query('SELECT 1 FROM paper_sim.orders WHERE id=$1', [orderId])
        if (!hasOrder.rowCount) await c.query('SELECT paper_sim.http_create_order($1,$2,$3,$4,$5)', [orderId, accountId, quoteId, 'sell', btc])
        await c.query('SELECT paper_sim.http_record_fill($1,$2,$3,$4)', [orderId, quoteId, `f:stop:${followId}`, btc])
        closedQty = formatUnits(btc, 8)
      }
    }
    await c.query("UPDATE tradefi_budget.follows SET status='stopped', version=version+1 WHERE id=$1", [followId])
    // Bug-A: 终态释放预算预留（budget→released_budget，幂等；keep/close 两个出口共用此单点）
    await c.query('SELECT tradefi_budget.release($1)', [followId])
    return { result: { id: followId, version: Number(follow.version) + 2, status: 'stopped', exit: input.exit, closedQty }, pending: false }
  }))
}

export async function getFollows(owner: string, id?: string) {
  return transaction(async c => {
    await subject(c, owner)
    const rows = await c.query('SELECT f.*,d.config FROM tradefi_budget.my_follows() f JOIN tradefi_follow_details d ON d.follow_id=f.id WHERE ($1::text IS NULL OR f.id=$1) ORDER BY f.id', [id ?? null])
    const tick = await c.query('SELECT price_units FROM paper_sim.market_ticks ORDER BY id DESC LIMIT 1')
    const markUnits = tick.rows[0] ? BigInt(tick.rows[0].price_units) : null
    const items = []
    for (const row of rows.rows) {
      // Execution-layer detail comes from the authoritative sources only:
      // balances from the old account table, fees/details from the sim journal.
      const accountId = 'paper:' + row.id
      const balances = await c.query('SELECT usdt_units, btc_units FROM paper_ledger.accounts WHERE id=$1', [accountId])
      const usdtUnits = balances.rows[0] ? BigInt(balances.rows[0].usdt_units) : 0n
      const btcUnits = balances.rows[0] ? BigInt(balances.rows[0].btc_units) : 0n
      const openOrders = await c.query('SELECT id, side, quantity, filled FROM paper_sim.orders WHERE account_id=$1 AND filled<quantity ORDER BY id', [accountId])
      const fees = await c.query('SELECT coalesce(sum(sf.fee_units),0) AS fee FROM paper_sim.fills sf JOIN paper_sim.orders o ON o.id=sf.order_id WHERE o.account_id=$1', [accountId])
      const lastSignal = await c.query('SELECT max(created_at) AS at FROM paper_ledger.fills WHERE account_id=$1', [accountId])
      const budgetUnits = parseUnits(String(row.budget), 6)
      const valueUnits = usdtUnits + (markUnits !== null ? (markUnits * btcUnits) / 100000000n : 0n)
      const netPnlUnits = valueUnits - budgetUnits
      items.push({
        id: row.id,
        version: row.version,
        config: row.config,
        status: row.status,
        createdAt: row.created_at.toISOString(),
        residualQty: '0.00000000',
        strategyId: row.strategy_id,
        strategyName: row.strategy_name,
        revisionId: row.revision_id,
        openOrders: openOrders.rows.map(o => ({ id: o.id, side: o.side, qty: formatUnits(BigInt(o.quantity), 8), filledQty: formatUnits(BigInt(o.filled), 8) })),
        positionQty: formatUnits(btcUnits, 8),
        netPnl: formatUnits(netPnlUnits, 6),
        fees: formatUnits(BigInt(fees.rows[0].fee), 6),
        lastSignalAt: lastSignal.rows[0].at ? lastSignal.rows[0].at.toISOString() : null,
        skipReason: null,
        authorReturnBps: null,
        followerReturnBps: null,
        reason: null,
      })
    }
    return items
  })
}
