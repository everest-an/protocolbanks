import { pool } from './follows'
import { FollowError } from './follows'

// R4 冲正入口：估值/链上台账错误通过独立冲正行修正，不改任何历史行。
// 只允许 ops 白名单（TRADEFI_OPS_USERS，逗号分隔 user id）经受控 HTTP 调用；
// 未配置即拒绝（fail closed）。金额一律整数最小单位；delta=0 无意义，422。
export function isOpsSubject(userId: string): boolean {
  const ops = (process.env.TRADEFI_OPS_USERS || '').split(',').map(s => s.trim()).filter(s => s.length > 0)
  return ops.includes(userId)
}

export type ValuationReversalInput = {
  target: 'valuation'; fillId: number; asset: 'BTC' | 'USDT'
  usdUnitsDelta: number; reason: string; correctedRate?: number; correctedRateSource?: string
}
export type ChainTxReversalInput = {
  target: 'chain_tx'; txid: string; field: 'amount_units' | 'fee_usd_units' | 'fee_native_units'
  unitsDelta: number; reason: string; correctedUsdRate?: number; correctedUsdRateSource?: string
}
export type ReversalInput = ValuationReversalInput | ChainTxReversalInput

export function validateReversalInput(input: ReversalInput): void {
  const delta = input.target === 'valuation' ? input.usdUnitsDelta : input.unitsDelta
  if (!Number.isInteger(delta) || delta === 0) throw new FollowError('REVERSAL_INVALID')
  if (typeof input.reason !== 'string' || input.reason.trim().length === 0) throw new FollowError('REVERSAL_INVALID')
  if (input.target === 'valuation') {
    if (!Number.isInteger(input.fillId)) throw new FollowError('REVERSAL_INVALID')
    if (input.asset !== 'BTC' && input.asset !== 'USDT') throw new FollowError('REVERSAL_INVALID')
    if ((input.correctedRate === undefined) !== (input.correctedRateSource === undefined)) throw new FollowError('REVERSAL_INVALID')
    if (input.correctedRate !== undefined && !(input.correctedRate > 0)) throw new FollowError('REVERSAL_INVALID')
    return
  }
  const FIELDS = ['amount_units', 'fee_usd_units', 'fee_native_units'] as const
  if (!(FIELDS as readonly string[]).includes(input.field)) throw new FollowError('REVERSAL_INVALID')
  if (typeof input.txid !== 'string' || input.txid.length === 0 || input.txid.length > 200) throw new FollowError('REVERSAL_INVALID')
  if ((input.correctedUsdRate === undefined) !== (input.correctedUsdRateSource === undefined)) throw new FollowError('REVERSAL_INVALID')
  if (input.correctedUsdRate !== undefined && !(input.correctedUsdRate > 0)) throw new FollowError('REVERSAL_INVALID')
}

export async function recordReversal(input: ReversalInput): Promise<{ reversalId: string; effectiveUnits: string }> {
  validateReversalInput(input)
  const c = await pool().connect()
  try {
    await c.query('BEGIN')
    if (input.target === 'valuation') {
      const v = await c.query('SELECT usd_units FROM paper_sim.journal_valuation WHERE fill_id=$1 AND asset=$2 FOR SHARE', [input.fillId, input.asset])
      if (!v.rowCount) { await c.query('ROLLBACK'); throw new FollowError('REVERSAL_TARGET_NOT_FOUND') }
      const ins = await c.query(
        `INSERT INTO paper_sim.journal_valuation_reversal(fill_id,asset,usd_units_delta,reason,corrected_rate,corrected_rate_source)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
        [input.fillId, input.asset, BigInt(input.usdUnitsDelta), input.reason, input.correctedRate ?? null, input.correctedRateSource ?? null],
      )
      const eff = await c.query(
        'SELECT usd_units + COALESCE(sum(usd_units_delta),0) AS effective FROM paper_sim.journal_valuation LEFT JOIN paper_sim.journal_valuation_reversal USING (fill_id, asset) WHERE fill_id=$1 AND asset=$2 GROUP BY usd_units',
        [input.fillId, input.asset],
      )
      await c.query('COMMIT')
      return { reversalId: String(ins.rows[0].id), effectiveUnits: eff.rows[0].effective }
    }
    const t = await c.query('SELECT 1 FROM tradefi_chain_txs WHERE txid=$1 FOR SHARE', [input.txid])
    if (!t.rowCount) { await c.query('ROLLBACK'); throw new FollowError('REVERSAL_TARGET_NOT_FOUND') }
    const ins = await c.query(
      `INSERT INTO tradefi_chain_txs_reversal(txid,field,units_delta,reason,corrected_usd_rate,corrected_usd_rate_source)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [input.txid, input.field, BigInt(input.unitsDelta), input.reason, input.correctedUsdRate ?? null, input.correctedUsdRateSource ?? null],
    )
    const eff = await c.query(
      `SELECT (COALESCE(t.${input.field},0) + COALESCE(sum(r.units_delta),0)) AS effective
       FROM tradefi_chain_txs t LEFT JOIN tradefi_chain_txs_reversal r ON r.txid=t.txid AND r.field=$2
       WHERE t.txid=$1 GROUP BY t.${input.field}`,
      [input.txid, input.field],
    )
    await c.query('COMMIT')
    return { reversalId: String(ins.rows[0].id), effectiveUnits: eff.rows[0].effective }
  } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e } finally { c.release() }
}
