import { formatUnits } from './calculations'
import { FollowError } from './follows'
import { pool } from './follows'

// Monthly statements over booked fee revenue (paper_sim.journal fee_revenue), per
// SETTLEMENT.md: author 3000 bps, eligible channel 1500 bps, floored, remainder to
// platform; no channel -> platform. Close freezes the period; duplicate close never
// double counts. Dispute freezes payable; claim preview only in claimable states.
// Dispute window accelerated by SHORT_DISPUTE_SECONDS (test env); production 7 days.
const AUTHOR_SHARE_BPS = 3000
const disputeSeconds = () => Number(process.env.SHORT_DISPUTE_SECONDS || 604800)

async function lazyAdvance(id: string) {
  const s = disputeSeconds()
  await pool().query(
    `UPDATE tradefi_statement.statements SET status='review', version=version+1
     WHERE id=$1 AND status='pending' AND now()-created_at >= make_interval(secs=>$2::double precision)`,
    [id, s / 2],
  )
  await pool().query(
    `UPDATE tradefi_statement.statements SET status='payable', version=version+1
     WHERE id=$1 AND status IN ('pending','review') AND now()-created_at >= make_interval(secs=>$2::double precision)`,
    [id, s],
  )
}

function rowShape(r: { [k: string]: unknown }) {
  return {
    id: String(r.id),
    version: Number(r.version),
    period: String(r.period),
    role: String(r.role),
    currency: String(r.currency),
    gross: formatUnits(BigInt(r.gross as number), 6),
    adjustments: formatUnits(BigInt(r.adjustments as number), 6),
    costs: formatUnits(BigInt(r.costs as number), 6),
    eligible: formatUnits(BigInt(r.eligible as number), 6),
    shareBps: Number(r.share_bps),
    payable: formatUnits(BigInt(r.payable as number), 6),
    status: String(r.status),
    attributionMode: String(r.attribution_mode),
    batchId: (r.batch_id as string | null) ?? null,
    entitlementId: (r.entitlement_id as string | null) ?? null,
    txId: (r.tx_id as string | null) ?? null,
  }
}

// Trusted monthly close. Idempotent per (period,role,subject): existing rows win, so
// re-closing never double counts and never recomputes a frozen period.
// Attribution (R2/SETTLEMENT.md): fees aggregate per (author, channel) — follows carry the
// channel_ref confirmed at follow time. Per group: author 3000 bps floor, channel 1500 bps
// floor when attributed; platform row = totalFees − Σauthor − Σchannel (no channel groups
// reduces to the frame7 direct split).
const CHANNEL_SHARE_BPS = 1500

export async function closePeriod(period: string) {
  const perGroup = await pool().query(
    `SELECT s.author_id, f.channel_ref, sum(j.delta_units) AS fees
     FROM paper_sim.journal j
     JOIN paper_sim.fills sf ON sf.id=j.fill_id
     JOIN paper_ledger.fills pf ON pf.id=sf.ledger_fill_id
     JOIN paper_sim.orders o ON o.id=sf.order_id
     JOIN tradefi_budget.follows f ON f.id=substr(o.account_id,7)
     JOIN tradefi_b1_revisions r ON r.id::text=f.revision_id
     JOIN tradefi_b1_strategies s ON s.id=r.strategy_id AND s.published_revision_id=r.id
     WHERE j.book='fee_revenue' AND to_char(pf.created_at,'YYYY-MM')=$1
     GROUP BY s.author_id, f.channel_ref ORDER BY s.author_id`,
    [period],
  )
  const total = await pool().query(
    `SELECT coalesce(sum(j.delta_units),0) AS fees FROM paper_sim.journal j
     JOIN paper_sim.fills sf ON sf.id=j.fill_id
     JOIN paper_ledger.fills pf ON pf.id=sf.ledger_fill_id
     WHERE j.book='fee_revenue' AND to_char(pf.created_at,'YYYY-MM')=$1`,
    [period],
  )
  const totalFees = BigInt(total.rows[0].fees)
  // Per-author rollup: gross = Σ group gross, payable = Σ floor(group × 3000bps).
  // Channel rollup: same floor rule at 1500 bps, subject = channel_ref.
  const authors = new Map<string, { gross: bigint; payable: bigint }>()
  const channels = new Map<string, { gross: bigint; payable: bigint }>()
  for (const row of perGroup.rows) {
    const gross = BigInt(row.fees)
    const author = authors.get(String(row.author_id)) || { gross: 0n, payable: 0n }
    author.gross += gross
    author.payable += (gross * BigInt(AUTHOR_SHARE_BPS)) / 10000n
    authors.set(String(row.author_id), author)
    if (row.channel_ref !== null && row.channel_ref !== undefined) {
      const ch = channels.get(String(row.channel_ref)) || { gross: 0n, payable: 0n }
      ch.gross += gross
      ch.payable += (gross * BigInt(CHANNEL_SHARE_BPS)) / 10000n
      channels.set(String(row.channel_ref), ch)
    }
  }
  const created: string[] = []
  for (const [subjectId, a] of authors) {
    const ins = await pool().query(
      `INSERT INTO tradefi_statement.statements(period,role,subject_id,gross,eligible,share_bps,payable,attribution_mode)
       VALUES ($1,'author',$2,$3,$3,$4,$5,'direct') ON CONFLICT (period,role,subject_id) DO NOTHING RETURNING id`,
      [period, subjectId, a.gross, AUTHOR_SHARE_BPS, a.payable],
    )
    if (ins.rowCount) created.push(String(ins.rows[0].id))
  }
  let channelPayableSum = 0n
  for (const [subjectId, ch] of channels) {
    channelPayableSum += ch.payable
    const ins = await pool().query(
      `INSERT INTO tradefi_statement.statements(period,role,subject_id,gross,eligible,share_bps,payable,attribution_mode)
       VALUES ($1,'channel',$2,$3,$3,$4,$5,'with_channel') ON CONFLICT (period,role,subject_id) DO NOTHING RETURNING id`,
      [period, subjectId, ch.gross, CHANNEL_SHARE_BPS, ch.payable],
    )
    if (ins.rowCount) created.push(String(ins.rows[0].id))
  }
  let authorPayableTotal = 0n
  for (const a of authors.values()) authorPayableTotal += a.payable
  const platformPayable = totalFees - authorPayableTotal - channelPayableSum
  const ins = await pool().query(
    `INSERT INTO tradefi_statement.statements(period,role,subject_id,gross,eligible,share_bps,payable,attribution_mode)
     VALUES ($1,'platform','platform',$2,$2,10000,$3,'direct') ON CONFLICT (period,role,subject_id) DO NOTHING RETURNING id`,
    [period, totalFees, platformPayable],
  )
  void ins
  return { period, authors: authors.size, channels: channels.size, created }
}

export async function listStatements(owner: string, period?: string) {
  const rows = await pool().query(
    'SELECT * FROM tradefi_statement.statements WHERE subject_id=$1 AND ($2::text IS NULL OR period=$2) ORDER BY period DESC, role',
    [owner, period ?? null],
  )
  for (const r of rows.rows) await lazyAdvance(String(r.id))
  const fresh = await pool().query(
    'SELECT * FROM tradefi_statement.statements WHERE subject_id=$1 AND ($2::text IS NULL OR period=$2) ORDER BY period DESC, role',
    [owner, period ?? null],
  )
  return fresh.rows.map(rowShape)
}

export async function getStatement(owner: string, id: string) {
  const own = await pool().query('SELECT id FROM tradefi_statement.statements WHERE id=$1 AND subject_id=$2', [id, owner])
  if (!own.rowCount) throw new FollowError('FOLLOW_NOT_FOUND')
  await lazyAdvance(id)
  const row = await pool().query('SELECT * FROM tradefi_statement.statements WHERE id=$1', [id])
  // 明细附可对齐来源（脱敏）：该归属该月各 fill 的费用与账锚，不含其他收款人身份
  const sources = await pool().query(
    `SELECT pf.id AS ledger_fill_id, pf.external_fill_id, sf.fee_units, pf.created_at
     FROM paper_sim.journal j
     JOIN paper_sim.fills sf ON sf.id=j.fill_id
     JOIN paper_ledger.fills pf ON pf.id=sf.ledger_fill_id
     JOIN paper_sim.orders o ON o.id=sf.order_id
     JOIN tradefi_budget.follows f ON f.id=substr(o.account_id,7)
     JOIN tradefi_b1_revisions r ON r.id::text=f.revision_id
     JOIN tradefi_b1_strategies s ON s.id=r.strategy_id AND s.published_revision_id=r.id
     WHERE j.book='fee_revenue' AND s.author_id=$1 AND to_char(pf.created_at,'YYYY-MM')=$2
     ORDER BY pf.id`,
    [owner, String(row.rows[0].period)],
  )
  return { ...rowShape(row.rows[0]), sources: sources.rows.map(s => ({ ledgerFillId: String(s.ledger_fill_id), externalRef: String(s.external_fill_id).slice(0, 8) + '…', fee: formatUnits(BigInt(s.fee_units), 6), at: s.created_at.toISOString() })) }
}

export async function disputeStatement(owner: string, id: string, input: { expectedVersion: number; reason: string }) {
  const c = await pool().connect()
  try {
    await c.query('BEGIN')
    const row = await c.query('SELECT * FROM tradefi_statement.statements WHERE id=$1 AND subject_id=$2 FOR UPDATE', [id, owner])
    if (!row.rowCount) { await c.query('ROLLBACK'); throw new FollowError('FOLLOW_NOT_FOUND') }
    if (Number(row.rows[0].version) !== input.expectedVersion) { await c.query('ROLLBACK'); throw new FollowError('VERSION_CONFLICT') }
    const status = String(row.rows[0].status)
    if (status !== 'pending' && status !== 'review') { await c.query('ROLLBACK'); throw new FollowError('ACTION_INVALID') }
    await c.query("UPDATE tradefi_statement.statements SET status='disputed', version=version+1 WHERE id=$1", [id])
    const d = await c.query('INSERT INTO tradefi_statement.disputes(statement_id,expected_version,reason,created_by) VALUES ($1,$2,$3,$4) RETURNING id', [id, input.expectedVersion, input.reason, owner])
    await c.query('COMMIT')
    return { disputeId: String(d.rows[0].id), status: 'disputed' }
  } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e } finally { c.release() }
}

export async function claimPreview(owner: string, id: string, expectedVersion: number) {
  const own = await pool().query('SELECT id FROM tradefi_statement.statements WHERE id=$1 AND subject_id=$2', [id, owner])
  if (!own.rowCount) throw new FollowError('FOLLOW_NOT_FOUND')
  await lazyAdvance(id)
  const fresh = await pool().query('SELECT * FROM tradefi_statement.statements WHERE id=$1', [id])
  const s = fresh.rows[0]
  if (Number(s.version) !== expectedVersion) throw new FollowError('VERSION_CONFLICT')
  const status = String(s.status)
  if (status !== 'payable' && status !== 'funded') throw new FollowError('ACTION_INVALID')
  return {
    network: process.env.SIM_CLAIM_NETWORK || 'NILE',
    contract: process.env.SIM_CLAIM_CONTRACT || 'TNSimClaimContract',
    token: 'USDT',
    batchId: `batch:${s.period}`,
    entitlementId: `ent:${s.id}`,
    recipient: owner,
    amountUnits: formatUnits(BigInt(s.payable), 6),
  }
}
