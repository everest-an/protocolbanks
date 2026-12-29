import type { Pool } from 'pg'

type Signal = { signalId: string; revisionId: string; sequence: number; symbol: string; targetBps: number; observedAt: string; expiresAt: string }
type Result = { signalId: string; status: 'accepted'; acceptedAt: string }

export class SignalStoreError extends Error {
  constructor(public readonly code: 'UNAUTHENTICATED' | 'INVALID_INPUT' | 'NOT_FOUND' | 'FORBIDDEN' | 'CONFLICT') { super(code) }
}

// The caller must authenticate the author and constrain the credential to the revision.
// This store is not an HTTP credential verifier. Its database role must be trusted.
export class SignalStore {
  constructor(private readonly pool: Pick<Pool, 'connect'>) {}

  async accept(principal: { authorId: string; revisionId: string }, input: Signal): Promise<Result> {
    if (!principal || typeof principal.authorId !== 'string' || !principal.authorId.trim() || typeof principal.revisionId !== 'string' || !principal.revisionId.trim()) throw new SignalStoreError('UNAUTHENTICATED')
    const { authorId } = principal
    if (!input || principal.revisionId !== input.revisionId) throw new SignalStoreError('NOT_FOUND')
    if (!input || typeof input.signalId !== 'string' || !input.signalId.trim() || typeof input.revisionId !== 'string' || !input.revisionId.trim() ||
      !Number.isSafeInteger(input.sequence) || input.sequence < 1 || input.symbol !== 'BTC/USDT' ||
      !Number.isInteger(input.targetBps) || input.targetBps < 0 || input.targetBps > 10000) throw new SignalStoreError('INVALID_INPUT')
    const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/
    const parse = (value: string) => {
      if (typeof value !== 'string' || !iso.test(value)) throw new SignalStoreError('INVALID_INPUT')
      const date = new Date(value)
      if (!Number.isFinite(date.getTime()) || date.toISOString() !== value) throw new SignalStoreError('INVALID_INPUT')
      return date
    }
    const observed = parse(input.observedAt), expires = parse(input.expiresAt)
    if (expires <= observed) throw new SignalStoreError('INVALID_INPUT')
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')
      // This lock serializes signals with each other and with strategy publication.
      const strategy = await client.query(`SELECT s.signal_source_id FROM tradefi_b1_strategies s
        JOIN tradefi_b1_revisions r ON r.strategy_id = s.id
        WHERE r.id::text = $1 AND s.author_id = $2 AND s.status = 'published' AND s.published_revision_id = r.id
        FOR UPDATE OF s`, [input.revisionId, authorId])
      if (!strategy.rowCount) throw new SignalStoreError('NOT_FOUND')
      const source = await client.query('SELECT id FROM tradefi_b1_signal_sources WHERE id = $1 AND author_id = $2 AND verified = true FOR SHARE', [strategy.rows[0].signal_source_id, authorId])
      if (!source.rowCount) throw new SignalStoreError('FORBIDDEN')
      const existing = await client.query('SELECT * FROM tradefi_b1_signals WHERE revision_id::text = $1 AND signal_id = $2', [input.revisionId, input.signalId])
      if (existing.rowCount) {
        const row = existing.rows[0]
        if (Number(row.sequence) !== input.sequence || row.symbol !== input.symbol || row.target_bps !== input.targetBps || row.observed_at.toISOString() !== input.observedAt || row.expires_at.toISOString() !== input.expiresAt) throw new SignalStoreError('CONFLICT')
        await client.query('COMMIT')
        return { signalId: row.signal_id, status: 'accepted', acceptedAt: row.accepted_at.toISOString() }
      }
      const time = await client.query('SELECT clock_timestamp() AS now')
      if (observed > time.rows[0].now || expires <= time.rows[0].now) throw new SignalStoreError('INVALID_INPUT')
      const latest = await client.query('SELECT sequence FROM tradefi_b1_signals WHERE revision_id::text = $1 ORDER BY sequence DESC LIMIT 1', [input.revisionId])
      if (latest.rowCount && input.sequence <= Number(latest.rows[0].sequence)) throw new SignalStoreError('CONFLICT')
      const inserted = await client.query(`INSERT INTO tradefi_b1_signals(revision_id,signal_id,sequence,symbol,target_bps,observed_at,expires_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING accepted_at`, [input.revisionId, input.signalId, input.sequence, input.symbol, input.targetBps, observed, expires])
      await client.query('COMMIT')
      return { signalId: input.signalId, status: 'accepted', acceptedAt: inserted.rows[0].accepted_at.toISOString() }
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally { client.release() }
  }
}
