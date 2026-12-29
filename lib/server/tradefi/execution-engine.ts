import { applyFill } from './order-state'
import { lossLimitHit } from './risk'
import { pool, transaction, subject } from './follows'

// Paper execution engine: one trusted writer per signal. For every active follow
// on the signal revision it sizes the target position from the follower's own
// equity, then books the delta order+fill through the ONLY controlled entry
// (paper_sim.http_create_order / paper_sim.http_record_fill, frame-1) with the
// follow owner as the transaction-local tradefi.subject. Prices are server-trusted
// sim market inputs; no client JSON reaches amounts. Per-follow failure isolation:
// one user's failure never blocks the others.

export type SignalExecutionInput = { signalId: string; revisionId: string; targetBps: number }
export type Execution = {
  followId: string
  status: 'filled' | 'skipped-flat' | 'unchanged'
  riskPaused?: boolean
  orderId?: string
  fillId?: string
  action?: 'buy' | 'sell'
  quantity?: string
}

async function ensureQuote(signalId: string, priceUnits: bigint): Promise<string> {
  const quoteId = `q:${signalId}:${priceUnits}`
  const c = await pool().connect()
  try {
    const existing = await c.query('SELECT 1 FROM paper_sim.quotes WHERE id=$1', [quoteId])
    if (!existing.rowCount) {
      await c.query('SELECT paper_sim.register_quote($1,$2,$3,clock_timestamp())', [quoteId, priceUnits, 'sim-engine'])
    }
    return quoteId
  } finally { c.release() }
}

export async function runSignalExecutions(signal: SignalExecutionInput, trustedPriceUnits: bigint): Promise<Execution[]> {
  const quoteId = await ensureQuote(signal.signalId, trustedPriceUnits)
  const follows = await pool().query(
    "SELECT id, owner_id FROM tradefi_budget.follows WHERE revision_id=$1 AND status='active' ORDER BY id",
    [signal.revisionId],
  )
  const executions: Execution[] = []
  for (const follow of follows.rows) {
    try {
      const result = await transaction(async c => {
        await subject(c, follow.owner_id)
        const accountId = 'paper:' + follow.id
        const acct = await c.query('SELECT usdt_units, btc_units FROM paper_ledger.accounts WHERE id=$1 AND owner_id=$2 FOR UPDATE', [accountId, follow.owner_id])
        if (!acct.rowCount) throw new Error('ACCOUNT_MISSING')
        const cash = BigInt(acct.rows[0].usdt_units)
        const btc = BigInt(acct.rows[0].btc_units)
        const equity = cash + (trustedPriceUnits * btc) / 100000000n
        // R3 风控闸：预算亏损达 lossLimitBps → 自动 pause，本信号不再开新仓。
        // engine 查询只取 status='active'，pause 后后续信号天然拒新开仓；恢复只走手动 resume。
        const risk = await c.query(
          `SELECT (f.budget*1000000)::bigint AS budget_units, fd.config->>'lossLimitBps' AS loss_limit
           FROM tradefi_budget.follows f
           JOIN tradefi_follow_details fd ON fd.follow_id=f.id
           WHERE f.id=$1 AND f.owner_id=$2 AND f.status='active' FOR UPDATE OF f`,
          [follow.id, follow.owner_id],
        )
        if (risk.rowCount && lossLimitHit(BigInt(risk.rows[0].budget_units), equity, Number(risk.rows[0].loss_limit))) {
          await c.query("UPDATE tradefi_budget.follows SET status='paused', version=version+1 WHERE id=$1", [follow.id])
          return { followId: follow.id, status: 'unchanged', riskPaused: true } as Execution
        }
        const target = (equity * BigInt(signal.targetBps) * 100000000n) / (10000n * trustedPriceUnits)
        const delta = target - btc
        if (delta === 0n) return { followId: follow.id, status: 'skipped-flat' } as Execution
        const side = delta > 0n ? 'buy' : 'sell'
        const qty = delta > 0n ? delta : -delta
        const orderId = `o:${follow.id}:${signal.signalId}`
        const existing = await c.query('SELECT 1 FROM paper_sim.orders WHERE id=$1', [orderId])
        if (!existing.rowCount) {
          await c.query('SELECT paper_sim.http_create_order($1,$2,$3,$4,$5)', [orderId, accountId, quoteId, side, qty])
        }
        const external = `f:${signal.signalId}:${follow.id}`
        const fill = await c.query('SELECT paper_sim.http_record_fill($1,$2,$3,$4) AS id', [orderId, quoteId, external, qty])
        const state = applyFill({ quantity: qty, filled: 0n, status: 'open' }, qty)
        return { followId: follow.id, status: state.status, orderId, fillId: String(fill.rows[0].id), action: side, quantity: qty.toString() } as Execution
      })
      executions.push(result)
    } catch {
      executions.push({ followId: follow.id, status: 'unchanged' })
    }
  }
  return executions
}
