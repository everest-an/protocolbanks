import fs from 'node:fs'
import path from 'node:path'

import { fileURLToPath } from 'node:url'

const OUT_DIR =
  process.env.POSITIONING_DATA_DIR ||
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '.data', 'positioning-research')
const COINS = [
  { coin: 'BTC', contract: 'BTC_USDT' },
  { coin: 'ETH', contract: 'ETH_USDT' },
  { coin: 'SOL', contract: 'SOL_USDT' },
]
const DAYS = 178
const HOUR = 3600
const now = Math.floor(Date.now() / 1000)
const end = Math.floor(now / HOUR) * HOUR
const start = end - DAYS * 86400

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function getJson(url, attempts = 4) {
  for (let i = 0; i < attempts; i += 1) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'protocolbanks-strategy-research' } })
      if (res.status === 429 || res.status >= 500) {
        await sleep(1500 * (i + 1))
        continue
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`)
      return await res.json()
    } catch (err) {
      if (i === attempts - 1) throw err
      await sleep(800 * (i + 1))
    }
  }
}

async function fetchCandles(contract) {
  const byTime = new Map()
  const chunkSeconds = 2000 * HOUR
  for (let from = start; from < end; from += chunkSeconds) {
    const to = Math.min(from + chunkSeconds - 1, end)
    const url =
      'https://api.gateio.ws/api/v4/futures/usdt/candlesticks' +
      `?contract=${contract}&interval=1h&from=${from}&to=${to}`
    const rows = await getJson(url)
    for (const row of Array.isArray(rows) ? rows : []) {
      const t = Number(row.t) * 1000
      byTime.set(t, {
        t,
        o: Number(row.o),
        h: Number(row.h),
        l: Number(row.l),
        c: Number(row.c),
        v: Number(row.v),
      })
    }
    await sleep(60)
  }
  return [...byTime.values()].sort((a, b) => a.t - b.t)
}

async function fetchStats(contract) {
  const byTime = new Map()
  let to = end
  let requests = 0
  let previousEarliest = Infinity
  while (to > start && requests < 240) {
    // Gate returns at most ~31 hourly points and only honours `to` reliably
    // when `from` is a short window before it. Query a rolling 7-day window.
    const from = Math.max(start, to - 7 * 86400)
    const url =
      'https://api.gateio.ws/api/v4/futures/usdt/contract_stats' +
      `?contract=${contract}&from=${from}&to=${to}&interval=1h`
    const rows = await getJson(url)
    if (!Array.isArray(rows) || rows.length === 0) break
    let earliest = Infinity
    for (const row of rows) {
      if (row.time < start || row.time > to) continue
      byTime.set(row.time * 1000, row)
      if (row.time < earliest) earliest = row.time
    }
    requests += 1
    if (earliest === Infinity || earliest <= start + HOUR) break
    if (earliest >= previousEarliest) {
      // Step back a full 30 hours if the API repeats the same page.
      to = previousEarliest === Infinity ? earliest - 31 * HOUR : previousEarliest - 31 * HOUR
    } else {
      previousEarliest = earliest
      to = earliest - 1
    }
    await sleep(90)
  }
  return { rows: [...byTime.values()].sort((a, b) => a.time - b.time), requests }
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true })
  const outFile = path.join(OUT_DIR, 'gate-positioning-178d.json')
  const existing = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : { meta: {}, coins: {} }
  const meta = { generatedAt: new Date().toISOString(), days: DAYS, start, end, interval: '1h' }

  for (const { coin, contract } of COINS) {
    console.log(`[${coin}] fetching...`)
    const candles = await fetchCandles(contract)
    console.log(`[${coin}] candles=${candles.length}`)
    const { rows: stats, requests } = await fetchStats(contract)
    console.log(`[${coin}] stats=${stats.length} requests=${requests} first=${stats[0] ? new Date(stats[0].time * 1000).toISOString() : 'none'} last=${stats[stats.length - 1] ? new Date(stats[stats.length - 1].time * 1000).toISOString() : 'none'}`)
    existing.coins[coin] = { contract, candles, stats }
  }
  existing.meta = meta
  fs.writeFileSync(outFile, JSON.stringify(existing))
  console.log('wrote', outFile, fs.statSync(outFile).size)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
