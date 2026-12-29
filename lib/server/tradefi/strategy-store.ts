import { randomUUID } from 'node:crypto'
import type { Pool, PoolClient } from 'pg'
import { failure } from './http'

type Draft = { name: string; kind: 'rules' | 'leader'; thesis: string; lossScenario: string; signalSourceId: string }
type Revision = { expectedVersion: number; thesis: string; lossScenario: string }
type Result = { id: string; revisionId: string; version: number; status: 'draft' | 'published' }

export class StrategyStoreError extends Error {
  constructor(public readonly code: 'UNAUTHENTICATED' | 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT' | 'INVALID_INPUT') {
    super(code)
  }
}

function principal(authorId: string) {
  if (typeof authorId !== 'string' || !authorId.trim()) throw new StrategyStoreError('UNAUTHENTICATED')
}
function text(value: unknown) {
  if (typeof value !== 'string' || !value.trim()) throw new StrategyStoreError('INVALID_INPUT')
}
function version(value: number) {
  if (!Number.isSafeInteger(value) || value < 1) throw new StrategyStoreError('INVALID_INPUT')
}

// The caller must derive authorId from an authenticated server-side session, never the request body.
// This store assumes its database role is trusted; clients must not obtain direct table access.
export class StrategyStore {
  constructor(private readonly pool: Pick<Pool, 'connect'>) {}

  private async transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')
      const result = await work(client)
      await client.query('COMMIT')
      return result
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }

  async createDraft(authorId: string, input: Draft): Promise<Result> {
    principal(authorId)
    for (const value of [input.name, input.thesis, input.lossScenario, input.signalSourceId]) text(value)
    if (input.kind !== 'rules' && input.kind !== 'leader') throw new StrategyStoreError('INVALID_INPUT')
    return this.transaction(async client => {
      const source = await client.query('SELECT id FROM tradefi_b1_signal_sources WHERE id = $1 AND author_id = $2 AND verified = true FOR SHARE', [input.signalSourceId, authorId])
      if (!source.rowCount) throw new StrategyStoreError('FORBIDDEN')
      const id = randomUUID(), revisionId = randomUUID()
      await client.query('INSERT INTO tradefi_b1_strategies (id, author_id, signal_source_id, name, kind, version, status) VALUES ($1,$2,$3,$4,$5,1,$6)', [id, authorId, input.signalSourceId, input.name, input.kind, 'draft'])
      await client.query('INSERT INTO tradefi_b1_revisions (id, strategy_id, thesis, loss_scenario, created_version) VALUES ($1,$2,$3,$4,1)', [revisionId, id, input.thesis, input.lossScenario])
      return { id, revisionId, version: 1, status: 'draft' }
    })
  }

  private async lockOwned(client: PoolClient, authorId: string, id: string, expectedVersion: number) {
    const result = await client.query('SELECT version, status FROM tradefi_b1_strategies WHERE id::text = $1 AND author_id = $2 FOR UPDATE', [id, authorId])
    if (!result.rowCount) throw new StrategyStoreError('NOT_FOUND')
    if (result.rows[0].version !== expectedVersion) throw new StrategyStoreError('CONFLICT')
    return result.rows[0] as { version: number; status: 'draft' | 'published' }
  }

  async revise(authorId: string, id: string, input: Revision): Promise<Result> {
    principal(authorId); text(id); version(input.expectedVersion); text(input.thesis); text(input.lossScenario)
    return this.transaction(async client => {
      const current = await this.lockOwned(client, authorId, id, input.expectedVersion)
      const revisionId = randomUUID(), next = current.version + 1
      await client.query('INSERT INTO tradefi_b1_revisions (id, strategy_id, thesis, loss_scenario, created_version) VALUES ($1,$2,$3,$4,$5)', [revisionId, id, input.thesis, input.lossScenario, next])
      await client.query('UPDATE tradefi_b1_strategies SET version = $2 WHERE id = $1', [id, next])
      return { id, revisionId, version: next, status: current.status }
    })
  }

  async publish(authorId: string, id: string, input: { expectedVersion: number; revisionId: string }): Promise<Result> {
    principal(authorId); text(id); version(input.expectedVersion); text(input.revisionId)
    return this.transaction(async client => {
      const current = await this.lockOwned(client, authorId, id, input.expectedVersion)
      const revision = await client.query('SELECT id FROM tradefi_b1_revisions WHERE strategy_id::text = $1 AND id::text = $2', [id, input.revisionId])
      if (!revision.rowCount) throw new StrategyStoreError('NOT_FOUND')
      const source = await client.query('SELECT s.id FROM tradefi_b1_signal_sources s JOIN tradefi_b1_strategies t ON t.signal_source_id = s.id WHERE t.id::text = $1 AND s.author_id = $2 AND s.verified = true FOR SHARE OF s', [id, authorId])
      if (!source.rowCount) throw new StrategyStoreError('FORBIDDEN')
      const next = current.version + 1
      await client.query("UPDATE tradefi_b1_strategies SET version = $2, status = 'published', published_revision_id = $3 WHERE id::text = $1", [id, next, input.revisionId])
      return { id, revisionId: input.revisionId, version: next, status: 'published' }
    })
  }
}

export function strategyFailure(error: unknown) {
  if (error instanceof StrategyStoreError) {
    if (error.code === 'UNAUTHENTICATED') return failure('UNAUTHENTICATED', 401)
    if (error.code === 'FORBIDDEN') return failure('FORBIDDEN', 403)
    if (error.code === 'NOT_FOUND') return failure('FOLLOW_NOT_FOUND', 404)
    if (error.code === 'CONFLICT') return failure('VERSION_CONFLICT', 409)
    return failure('INVALID_INPUT', 400)
  }
  if (typeof error === 'object' && error && 'code' in error && error.code === '42501') return failure('FORBIDDEN', 403)
  return failure('DATABASE_UNAVAILABLE', 503, true)
}
