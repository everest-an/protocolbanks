import { Pool } from 'pg'
import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { Duplex } from 'node:stream'
import { SignalStore } from '../../lib/server/tradefi/signal-store'

const pool = new Pool({ user: 'signal_test', database: 'signal_test_final', ssl: false, connectionTimeoutMillis: 5000,
  stream: () => {
    const child = spawn('docker', ['exec', '-i', 'tradefi-signals-isolated-test', 'nc', '127.0.0.1', '5432'])
    const stream = Duplex.from({ readable: child.stdout, writable: child.stdin })
    child.on('error', error => stream.destroy(error))
    child.on('exit', code => { if (code) stream.destroy(new Error(`database tunnel exited: ${code}`)) })
    stream.on('close', () => child.kill())
    return Object.assign(stream, { setNoDelay() {}, ref() {}, unref() {}, connect() { process.nextTick(() => stream.emit('connect')) } })
  },
})
const store = new SignalStore(pool)
const rev = randomUUID()
const revB = randomUUID()
const strategyA = randomUUID()
const strategyB = randomUUID()
const sourceA = randomUUID()
const sourceB = randomUUID()
const base = { signalId: 's1', revisionId: rev, sequence: 1, symbol: 'BTC/USDT', targetBps: 1000, observedAt: '2026-01-01T00:00:00.000Z', expiresAt: '2099-01-01T00:00:00.000Z' }

beforeAll(async () => {
  await pool.query('INSERT INTO tradefi_b1_signal_sources VALUES ($1,$2,true),($3,$4,true)', [sourceA, 'author-a', sourceB, 'author-b'])
  await pool.query("INSERT INTO tradefi_b1_strategies(id,author_id,signal_source_id,name,kind,version,status) VALUES ($1,'author-a',$2,'a','rules',1,'draft'),($3,'author-b',$4,'b','rules',1,'draft')", [strategyA, sourceA, strategyB, sourceB])
  await pool.query("INSERT INTO tradefi_b1_revisions VALUES ($1,$2,'t','l',1),($3,$4,'t','l',1)", [rev, strategyA, revB, strategyB])
  await pool.query("UPDATE tradefi_b1_strategies SET status='published',published_revision_id=$1 WHERE id=$2", [rev, strategyA])
  await pool.query("UPDATE tradefi_b1_strategies SET status='published',published_revision_id=$1 WHERE id=$2", [revB, strategyB])
})
afterAll(async () => { await pool.end() })

it('accepts one signal and returns the same result for identical retries', async () => {
  const first = await store.accept({ authorId: 'author-a', revisionId: rev }, base)
  expect(first).toMatchObject({ signalId: 's1', status: 'accepted' })
  expect(await store.accept({ authorId: 'author-a', revisionId: rev }, base)).toEqual(first)
  await expect(store.accept({ authorId: 'author-a', revisionId: rev }, { ...base, targetBps: 2000 })).rejects.toMatchObject({ code: 'CONFLICT' })
})

it('rejects unauthorized revisions, invalid windows, fields and out of order sequences', async () => {
  await expect(store.accept({ authorId: 'author-b', revisionId: rev }, base)).rejects.toMatchObject({ code: 'NOT_FOUND' })
  await expect(store.accept({ authorId: '', revisionId: rev }, base)).rejects.toMatchObject({ code: 'UNAUTHENTICATED' })
  for (const input of [
    { ...base, signalId: 'bad', sequence: 0 },
    { ...base, signalId: 'bad', sequence: 2, targetBps: 10001 },
    { ...base, signalId: 'bad', sequence: 2, observedAt: 'not-a-date' },
    { ...base, signalId: 'bad', sequence: 2, observedAt: '2099-01-01T00:00:00.000Z' },
    { ...base, signalId: 'bad', sequence: 2, expiresAt: '2020-01-01T00:00:00.000Z' },
  ]) await expect(store.accept({ authorId: 'author-a', revisionId: rev }, input)).rejects.toMatchObject({ code: 'INVALID_INPUT' })
  await expect(store.accept({ authorId: 'author-a', revisionId: rev }, { ...base, signalId: 'stale' })).rejects.toMatchObject({ code: 'CONFLICT' })
})

it('serializes concurrent different payloads and isolates revisions', async () => {
  const next = { ...base, signalId: 'race', sequence: 2 }
  const results = await Promise.allSettled([store.accept({ authorId: 'author-a', revisionId: rev }, next), store.accept({ authorId: 'author-a', revisionId: rev }, { ...next, targetBps: 42 })])
  expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
  expect(results.filter(r => r.status === 'rejected')).toHaveLength(1)
  await expect(store.accept({ authorId: 'author-b', revisionId: revB }, { ...base, revisionId: revB })).resolves.toMatchObject({ signalId: 's1' })
  const count = await pool.query('SELECT count(*)::int AS n FROM tradefi_b1_signals WHERE revision_id = ANY($1::uuid[])', [[rev, revB]])
  expect(count.rows[0].n).toBe(3)
})
