import { StrategyStore } from '../../lib/server/tradefi/strategy-store'
import { Pool } from 'pg'
import { spawn } from 'node:child_process'
import { Duplex } from 'node:stream'

describe('strategy store security boundary', () => {
  it('rejects an empty authenticated principal before accessing the database', async () => {
    const pool = { connect: jest.fn() }
    const store = new StrategyStore(pool as never)
    await expect(store.createDraft('', { name: 'A', kind: 'rules', thesis: 'T', lossScenario: 'L', signalSourceId: 'source' })).rejects.toMatchObject({ code: 'UNAUTHENTICATED' })
    expect(pool.connect).not.toHaveBeenCalled()
  })
})

// Explicit opt-in: only the isolated container-side cluster and dedicated database are reachable.
const integration = process.env.TRADEFI_B1_INTEGRATION === '1' ? describe : describe.skip
integration('isolated PostgreSQL strategy lifecycle', () => {
  let pool: Pool
  let store: StrategyStore
  beforeAll(async () => {
    pool = new Pool({
      user: 'tradefi_b1', database: 'tradefi_b1_strategies', ssl: false,
      connectionTimeoutMillis: 5000, query_timeout: 5000,
      stream: () => {
        const child = spawn('docker', ['exec', '-i', 'tradefi-sol-test-db', 'nc', '127.0.0.1', '55432'])
        const stream = Duplex.from({ readable: child.stdout, writable: child.stdin })
        child.on('error', error => stream.destroy(error))
        child.on('exit', code => {
          if (code) stream.destroy(new Error(`docker database tunnel exited: ${code}`))
        })
        stream.on('close', () => child.kill())
        return Object.assign(stream, {
          setNoDelay() {},
          ref() {},
          unref() {},
          connect() { process.nextTick(() => stream.emit('connect')) },
        })
      },
    })
    store = new StrategyStore(pool)
    await pool.query("INSERT INTO tradefi_b1_signal_sources(id,author_id,verified) VALUES ('source-a','author-a',true),('source-b','author-b',true),('unverified','author-a',false) ON CONFLICT (id) DO NOTHING")
  })
  afterAll(async () => { await pool.end() })

  it('enforces source ownership, version conflicts and publication isolation', async () => {
    const draft = { name: 'draft', kind: 'rules' as const, thesis: 'initial', lossScenario: 'loss', signalSourceId: 'source-a', authorId: 'author-b' }
    await expect(store.createDraft('author-b', draft)).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(store.createDraft('author-a', { ...draft, signalSourceId: 'unverified' })).rejects.toMatchObject({ code: 'FORBIDDEN' })
    const created = await store.createDraft('author-a', draft)
    const second = await store.createDraft('author-b', { ...draft, signalSourceId: 'source-b' })
    expect(created).toMatchObject({ version: 1, status: 'draft' })
    await expect(store.revise('author-b', created.id, { expectedVersion: 1, thesis: 'stolen', lossScenario: 'x' })).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await expect(store.publish('author-b', created.id, { expectedVersion: 1, revisionId: created.revisionId })).rejects.toMatchObject({ code: 'NOT_FOUND' })
    const revisions = await Promise.allSettled([store.revise('author-a', created.id, { expectedVersion: 1, thesis: 'one', lossScenario: 'x' }), store.revise('author-a', created.id, { expectedVersion: 1, thesis: 'two', lossScenario: 'y' })])
    expect(revisions.filter(r => r.status === 'fulfilled')).toHaveLength(1)
    const failed = revisions.find(r => r.status === 'rejected') as PromiseRejectedResult
    expect(failed.reason).toMatchObject({ code: 'CONFLICT' })
    const revised = (revisions.find(r => r.status === 'fulfilled') as PromiseFulfilledResult<Awaited<ReturnType<typeof store.revise>>>).value
    await expect(store.publish('author-a', created.id, { expectedVersion: 1, revisionId: revised.revisionId })).rejects.toMatchObject({ code: 'CONFLICT' })
    await expect(store.publish('author-a', created.id, { expectedVersion: 2, revisionId: second.revisionId })).rejects.toMatchObject({ code: 'NOT_FOUND' })
    const published = await store.publish('author-a', created.id, { expectedVersion: 2, revisionId: revised.revisionId })
    expect(published).toMatchObject({ version: 3, status: 'published', revisionId: revised.revisionId })
    const rows = await pool.query('SELECT author_id, version, status, published_revision_id FROM tradefi_b1_strategies WHERE id = $1', [created.id])
    expect(rows.rows[0]).toMatchObject({ author_id: 'author-a', version: 3, status: 'published', published_revision_id: revised.revisionId })
    const count = await pool.query('SELECT count(*)::int AS n FROM tradefi_b1_revisions WHERE strategy_id = $1', [created.id])
    expect(count.rows[0].n).toBe(2)
    const next = await store.revise('author-a', created.id, { expectedVersion: 3, thesis: 'future draft', lossScenario: 'new loss' })
    expect(next).toMatchObject({ version: 4, status: 'published' })
    const pointer = await pool.query('SELECT published_revision_id FROM tradefi_b1_strategies WHERE id = $1', [created.id])
    expect(pointer.rows[0].published_revision_id).toBe(revised.revisionId)
    const original = await pool.query('SELECT thesis FROM tradefi_b1_revisions WHERE id = $1', [created.revisionId])
    expect(original.rows[0].thesis).toBe('initial')
    const ownRevision = await store.revise('author-b', second.id, { expectedVersion: 1, thesis: 'B revision', lossScenario: 'B loss' })
    await expect(store.publish('author-b', second.id, { expectedVersion: 2, revisionId: ownRevision.revisionId })).resolves.toMatchObject({ version: 3, status: 'published' })
  })

  it('rechecks a revoked source before publishing and leaves the draft unchanged', async () => {
    const sourceId = `revoked-${Date.now()}`
    await pool.query('INSERT INTO tradefi_b1_signal_sources(id,author_id,verified) VALUES ($1,$2,true)', [sourceId, 'author-a'])
    const created = await store.createDraft('author-a', { name: 'revoked source', kind: 'leader', thesis: 'T', lossScenario: 'L', signalSourceId: sourceId })
    await pool.query('UPDATE tradefi_b1_signal_sources SET verified = false WHERE id = $1', [sourceId])
    await expect(store.publish('author-a', created.id, { expectedVersion: 1, revisionId: created.revisionId })).rejects.toMatchObject({ code: 'FORBIDDEN' })
    const row = await pool.query('SELECT version,status,published_revision_id FROM tradefi_b1_strategies WHERE id = $1', [created.id])
    expect(row.rows[0]).toEqual({ version: 1, status: 'draft', published_revision_id: null })
  })

  it('rolls back strategy creation when the revision insert fails in PostgreSQL', async () => {
    await pool.query(`CREATE OR REPLACE FUNCTION tradefi_b1_test_revision_failure() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.thesis = '__b1_injected_failure__' THEN RAISE EXCEPTION 'injected revision failure'; END IF;
        RETURN NEW;
      END $$;
      CREATE OR REPLACE TRIGGER tradefi_b1_test_revision_failure BEFORE INSERT ON tradefi_b1_revisions
      FOR EACH ROW EXECUTE FUNCTION tradefi_b1_test_revision_failure()`)
    const before = await pool.query('SELECT count(*)::int AS n FROM tradefi_b1_strategies')
    await expect(store.createDraft('author-a', { name: 'rollback', kind: 'rules', thesis: '__b1_injected_failure__', lossScenario: 'L', signalSourceId: 'source-a' })).rejects.toThrow('injected revision failure')
    const after = await pool.query('SELECT count(*)::int AS n FROM tradefi_b1_strategies')
    expect(after.rows[0].n).toBe(before.rows[0].n)
    await expect(store.createDraft('author-a', { name: "x'); DELETE FROM tradefi_b1_strategies; --", kind: 'rules', thesis: 'parameterized', lossScenario: 'L', signalSourceId: 'source-a' })).resolves.toMatchObject({ version: 1 })
    const final = await pool.query('SELECT count(*)::int AS n FROM tradefi_b1_strategies')
    expect(final.rows[0].n).toBe(before.rows[0].n + 1)
  })
})
