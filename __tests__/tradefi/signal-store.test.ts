import { Pool } from 'pg'
import { randomUUID } from 'node:crypto'
import { SignalStore } from '../../lib/server/tradefi/signal-store'

describe('signal store validation (no database)', () => {
  it('rejects unauthenticated and malformed signals before borrowing a client', async () => {
    const connect = jest.fn()
    const store = new SignalStore({ connect } as never)
    const revisionId = '00000000-0000-4000-8000-000000000001'
    const input = {
      signalId: 's1',
      revisionId,
      sequence: 1,
      symbol: 'BTC/USDT',
      targetBps: 1000,
      observedAt: '2026-01-01T00:00:00.000Z',
      expiresAt: '2099-01-01T00:00:00.000Z',
    }
    await expect(store.accept({ authorId: '', revisionId }, input)).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
    })
    await expect(
      store.accept({ authorId: 'author-a', revisionId }, { ...input, revisionId: 'other' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await expect(
      store.accept({ authorId: 'author-a', revisionId }, { ...input, symbol: 'ETH/USDT' }),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' })
    expect(connect).not.toHaveBeenCalled()
  })
})

// Opt-in integration suite: set TRADEFI_SIGNAL_INTEGRATION=1 and TEST_DATABASE_URL
// to a disposable PostgreSQL database with scripts/tradefi-b1.sql and
// scripts/tradefi-signals.sql applied. CI runs this in its own Postgres service job.
const connectionString = process.env.TEST_DATABASE_URL
const integration =
  process.env.TRADEFI_SIGNAL_INTEGRATION === '1' && connectionString ? describe : describe.skip

integration('signal store against disposable PostgreSQL', () => {
  let pool: Pool
  let store: SignalStore
  const rev = randomUUID()
  const revB = randomUUID()
  const strategyA = randomUUID()
  const strategyB = randomUUID()
  const sourceA = randomUUID()
  const sourceB = randomUUID()
  const base = {
    signalId: 's1',
    revisionId: rev,
    sequence: 1,
    symbol: 'BTC/USDT',
    targetBps: 1000,
    observedAt: '2026-01-01T00:00:00.000Z',
    expiresAt: '2099-01-01T00:00:00.000Z',
  }

  beforeAll(async () => {
    pool = new Pool({
      connectionString: connectionString!,
      ssl: false,
      connectionTimeoutMillis: 5000,
      query_timeout: 5000,
    })
    store = new SignalStore(pool)
    await pool.query('INSERT INTO tradefi_b1_signal_sources VALUES ($1,$2,true),($3,$4,true)', [
      sourceA,
      'author-a',
      sourceB,
      'author-b',
    ])
    await pool.query(
      "INSERT INTO tradefi_b1_strategies(id,author_id,signal_source_id,name,kind,version,status) VALUES ($1,'author-a',$2,'a','rules',1,'draft'),($3,'author-b',$4,'b','rules',1,'draft')",
      [strategyA, sourceA, strategyB, sourceB],
    )
    await pool.query("INSERT INTO tradefi_b1_revisions VALUES ($1,$2,'t','l',1),($3,$4,'t','l',1)", [
      rev,
      strategyA,
      revB,
      strategyB,
    ])
    await pool.query(
      "UPDATE tradefi_b1_strategies SET status='published',published_revision_id=$1 WHERE id=$2",
      [rev, strategyA],
    )
    await pool.query(
      "UPDATE tradefi_b1_strategies SET status='published',published_revision_id=$1 WHERE id=$2",
      [revB, strategyB],
    )
  })
  afterAll(async () => {
    await pool.end()
  })

  it('accepts one signal and returns the same result for identical retries', async () => {
    const first = await store.accept({ authorId: 'author-a', revisionId: rev }, base)
    expect(first).toMatchObject({ signalId: 's1', status: 'accepted' })
    expect(await store.accept({ authorId: 'author-a', revisionId: rev }, base)).toEqual(first)
    await expect(
      store.accept({ authorId: 'author-a', revisionId: rev }, { ...base, targetBps: 2000 }),
    ).rejects.toMatchObject({ code: 'CONFLICT' })
  })

  it('rejects unauthorized revisions, invalid windows, fields and out of order sequences', async () => {
    await expect(
      store.accept({ authorId: 'author-b', revisionId: rev }, base),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await expect(
      store.accept({ authorId: '', revisionId: rev }, base),
    ).rejects.toMatchObject({ code: 'UNAUTHENTICATED' })
    for (const input of [
      { ...base, signalId: 'bad', sequence: 0 },
      { ...base, signalId: 'bad', sequence: 2, targetBps: 10001 },
      { ...base, signalId: 'bad', sequence: 2, observedAt: 'not-a-date' },
      { ...base, signalId: 'bad', sequence: 2, observedAt: '2099-01-01T00:00:00.000Z' },
      { ...base, signalId: 'bad', sequence: 2, expiresAt: '2020-01-01T00:00:00.000Z' },
    ]) {
      await expect(
        store.accept({ authorId: 'author-a', revisionId: rev }, input),
      ).rejects.toMatchObject({ code: 'INVALID_INPUT' })
    }
    await expect(
      store.accept({ authorId: 'author-a', revisionId: rev }, { ...base, signalId: 'stale' }),
    ).rejects.toMatchObject({ code: 'CONFLICT' })
  })

  it('serializes concurrent different payloads and isolates revisions', async () => {
    const next = { ...base, signalId: 'race', sequence: 2 }
    const results = await Promise.allSettled([
      store.accept({ authorId: 'author-a', revisionId: rev }, next),
      store.accept({ authorId: 'author-a', revisionId: rev }, { ...next, targetBps: 42 }),
    ])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1)
    await expect(
      store.accept({ authorId: 'author-b', revisionId: revB }, { ...base, revisionId: revB }),
    ).resolves.toMatchObject({ signalId: 's1' })
    const count = await pool.query(
      'SELECT count(*)::int AS n FROM tradefi_b1_signals WHERE revision_id = ANY($1::uuid[])',
      [[rev, revB]],
    )
    expect(count.rows[0].n).toBe(3)
  })
})
