import { getTradefiPool } from './db'
import { publicLeaderId } from './public-id'

function pool() {
  return getTradefiPool('discovery')
}

export function parseDiscoveryQuery(params: URLSearchParams) {
  const allowed = ['kind', 'risk', 'minDays', 'maxDrawdownBps', 'q', 'window', 'sort', 'cursor', 'limit']
  for (const key of params.keys()) if (!allowed.includes(key) || params.getAll(key).length !== 1) throw new Error('Invalid query')
  const choice = (key: string, values: string[], fallback: string | null = null) => {
    const value = params.get(key) ?? fallback
    if (value !== null && !values.includes(value)) throw new Error('Invalid query')
    return value
  }
  const integer = (key: string, max: number) => {
    const raw = params.get(key)
    if (raw === null) return null
    if (!/^\d+$/.test(raw)) throw new Error('Invalid query')
    const value = Number(raw)
    if (!Number.isSafeInteger(value) || value > max) throw new Error('Invalid query')
    return value
  }
  const limit = integer('limit', 50) ?? 20
  if (limit < 1) throw new Error('Invalid query')
  const cursor = params.get('cursor')
  if (cursor && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cursor)) throw new Error('Invalid query')
  return { kind: choice('kind', ['rules', 'leader']), risk: choice('risk', ['low', 'medium', 'high']), minDays: integer('minDays', 100000), maxDrawdownBps: integer('maxDrawdownBps', 10000), q: params.get('q')?.trim() || null, window: choice('window', ['7d', '30d', '90d'], '30d'), sort: choice('sort', ['drawdown', 'age', 'netReturn'], 'drawdown'), cursor, limit }
}

export function mapStrategy(row: Record<string, unknown>) {
  return { id: row.id, name: row.name, kind: row.kind, leaderId: typeof row.author_id === 'string' ? publicLeaderId(row.author_id) : null, revisionId: row.published_revision_id, risk: null, source: null, startedAt: null, days: null, netReturnBps: null, maxDrawdownBps: null, updatedAt: null, reason: 'METRICS_UNAVAILABLE' }
}

const visible = "s.status = 'published' AND s.published_revision_id IS NOT NULL"
export async function listStrategies(query: ReturnType<typeof parseDiscoveryQuery>) {
  if (query.risk !== null || query.minDays !== null || query.maxDrawdownBps !== null) return { items: [], nextCursor: null }
  const result = await pool().query(`SELECT s.* FROM tradefi_b1_strategies s WHERE ${visible} AND ($1::text IS NULL OR s.kind=$1) AND ($2::text IS NULL OR position(lower($2) in lower(s.name)) > 0) AND ($3::uuid IS NULL OR s.id > $3::uuid) ORDER BY s.id LIMIT $4`, [query.kind, query.q, query.cursor, query.limit + 1])
  const rows = result.rows.slice(0, query.limit)
  return { items: rows.map(mapStrategy), nextCursor: result.rows.length > query.limit ? rows[rows.length - 1].id : null }
}

export async function getStrategy(id: string) {
  const result = await pool().query(`SELECT s.*, r.thesis, r.loss_scenario FROM tradefi_b1_strategies s JOIN tradefi_b1_revisions r ON r.id = s.published_revision_id AND r.strategy_id = s.id WHERE ${visible} AND s.id::text=$1`, [id])
  if (!result.rowCount) return null
  const row = result.rows[0]
  return { ...mapStrategy(row), thesis: row.thesis, lossScenario: row.loss_scenario, feeBps: null, curve: [], capacityRemaining: null }
}

export async function getLeader(id: string) {
  if (!/^ldr_[0-9a-f]{20}$/.test(id)) return null
  const authors = await pool().query(`SELECT DISTINCT s.author_id FROM tradefi_b1_strategies s WHERE ${visible}`)
  const authorId = authors.rows
    .map((row) => String(row.author_id))
    .find((candidate) => publicLeaderId(candidate) === id)
  if (!authorId) return null
  const result = await pool().query(`SELECT s.* FROM tradefi_b1_strategies s WHERE ${visible} AND s.author_id=$1 ORDER BY s.id`, [authorId])
  if (!result.rowCount) return null
  return { id, displayName: null, verified: null, strategies: result.rows.map(mapStrategy), reason: 'AUTHOR_PROFILE_UNAVAILABLE' }
}
