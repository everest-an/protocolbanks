import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dataDir = process.env.POSITIONING_DATA_DIR || path.join(repoRoot, '.data', 'positioning-research')
const file = path.join(dataDir, 'gate-positioning-178d.json')
const data = JSON.parse(fs.readFileSync(file, 'utf8'))
const COINS = ['BTC', 'ETH', 'SOL']
const HOURS_PER_YEAR = 24 * 365
const FEE_RATE = 0.00045
const SLIPPAGE_RATE = 0.0005
const COST_RATE = FEE_RATE + SLIPPAGE_RATE
const DAY = 24

function align(coin) {
  const { candles, stats } = data.coins[coin]
  const statByTime = new Map(stats.map((s) => [s.time * 1000, s]))
  const rows = []
  for (const c of candles) {
    const s = statByTime.get(c.t)
    if (!s) continue
    rows.push({
      t: c.t,
      c: c.c,
      lsrTaker: Number(s.lsr_taker),
      lsrAccount: Number(s.lsr_account),
      topLsrSize: Number(s.top_lsr_size),
      openInterestUsd: Number(s.open_interest_usd),
      funding: Number(s.last_funding_rate),
      longLiqUsd: Number(s.long_liq_usd),
      shortLiqUsd: Number(s.short_liq_usd),
    })
  }
  return rows
}

function rollingZ(values, window) {
  const n = values.length
  const out = new Array(n).fill(null)
  let sum = 0
  let sumSq = 0
  let count = 0
  for (let i = 0; i < n; i += 1) {
    const v = values[i]
    if (Number.isFinite(v)) { sum += v; sumSq += v * v; count += 1 }
    if (i >= window) {
      const old = values[i - window]
      if (Number.isFinite(old)) { sum -= old; sumSq -= old * old; count -= 1 }
    }
    if (count >= Math.min(24, window)) {
      const mean = sum / count
      const sd = Math.sqrt(Math.max(0, sumSq / count - mean * mean))
      if (sd > 0) out[i] = (v - mean) / sd
    }
  }
  return out
}

function smooth(values, L) {
  const n = values.length
  const out = new Array(n).fill(null)
  for (let i = L - 1; i < n; i += 1) {
    let s = 0
    for (let j = 0; j < L; j += 1) s += values[i - j]
    out[i] = s / L
  }
  return out
}

function buildFeatures(rows) {
  const n = rows.length
  const log = (x) => Math.log(Math.max(x, 1e-9))
  const topLog = rows.map((r) => log(r.topLsrSize))
  const retailLog = rows.map((r) => log(r.lsrAccount))
  const oiLog = rows.map((r) => log(r.openInterestUsd))
  const funding = rows.map((r) => r.funding)
  const liqNet = rows.map((r) => (r.longLiqUsd - r.shortLiqUsd) / Math.max(r.openInterestUsd, 1))
  const cache = new Map()
  const z = (key, values, W) => {
    const k = `${key}:${W}`
    if (!cache.has(k)) cache.set(k, rollingZ(values, W))
    return cache.get(k)
  }
  const change = (key, values, L) => {
    const k = `${key}:c${L}`
    if (!cache.has(k)) cache.set(k, values.map((v, i) => (i >= L ? v - values[i - L] : null)))
    return cache.get(k)
  }
  return { rows, topLog, retailLog, oiLog, funding, liqNet, z, change }
}

const series = {}
for (const coin of COINS) series[coin] = buildFeatures(align(coin))
// common timestamps
let times = series.BTC.rows.map((r) => r.t)
for (const coin of COINS) {
  const set = new Set(series[coin].rows.map((r) => r.t))
  times = times.filter((t) => set.has(t))
}
times.sort((a, b) => a - b)
console.log('common', times.length, new Date(times[0]).toISOString(), '->', new Date(times[times.length - 1]).toISOString())

// Reindex each coin features to common times; return prices/funding arrays.
const C = {}
for (const coin of COINS) {
  const idxByTime = new Map(series[coin].rows.map((r, i) => [r.t, i]))
  const map = times.map((t) => idxByTime.get(t))
  const pick = (arr) => map.map((i) => arr[i] ?? null)
  C[coin] = {
    close: pick(series[coin].rows.map((r) => r.c)),
    funding: pick(series[coin].funding),
    topLog: pick(series[coin].topLog),
    retailLog: pick(series[coin].retailLog),
    oiLog: pick(series[coin].oiLog),
  }
  const zTop168 = pick(series[coin].z('top168', series[coin].topLog, 168))
  const zTop336 = pick(series[coin].z('top336', series[coin].topLog, 336))
  const zRet168 = pick(series[coin].z('ret168', series[coin].retailLog, 168))
  const zRet336 = pick(series[coin].z('ret336', series[coin].retailLog, 336))
  const zFund168 = pick(series[coin].z('fund168', series[coin].funding, 168))
  const zFund336 = pick(series[coin].z('fund336', series[coin].funding, 336))
  const oiChg24 = series[coin].change('oi24', series[coin].oiLog, 24)
  const oiChg72 = series[coin].change('oi72', series[coin].oiLog, 72)
  C[coin].zTop168 = zTop168
  C[coin].zTop336 = zTop336
  C[coin].zRet168 = zRet168
  C[coin].zRet336 = zRet336
  C[coin].zFund168 = zFund168
  C[coin].zFund336 = zFund336
  C[coin].zOi24_168 = pick(series[coin].z('oi24_168', oiChg24, 168))
  C[coin].zOi24_336 = pick(series[coin].z('oi24_336', oiChg24, 336))
  C[coin].zOi72_168 = pick(series[coin].z('oi72_168', oiChg72, 168))
  C[coin].zOi72_336 = pick(series[coin].z('oi72_336', oiChg72, 336))
  C[coin].zLiq168 = pick(series[coin].z('liq168', series[coin].liqNet, 168))
  // smoothed top z over 24h
  C[coin].zTop168_s24 = smooth(C[coin].zTop168, 24)
  C[coin].zTop336_s24 = smooth(C[coin].zTop336, 24)
}
// smooth preserves null leading; okay.

const WARMUP = 14 * DAY

function sim(rule, opts = {}) {
  const { rebalanceHours = 24, offset = 0, mode = 'timeseries' } = opts
  const n = times.length
  const posByCoin = {}
  const retsByCoin = {}
  for (const coin of COINS) {
    posByCoin[coin] = new Array(n).fill(0)
    retsByCoin[coin] = new Array(n).fill(0)
  }
  let lastRebalance = -1
  let curPos = Object.fromEntries(COINS.map((c) => [c, 0]))
  for (let i = WARMUP; i < n - 1; i += 1) {
    const isRebalance = lastRebalance === -1 ? (i - WARMUP) % rebalanceHours === offset : i - lastRebalance >= rebalanceHours
    if (isRebalance) {
      lastRebalance = i
      const targets = rule(i)
      curPos = Object.fromEntries(COINS.map((c) => [c, targets?.[c] ?? 0]))
    }
    for (const coin of COINS) {
      posByCoin[coin][i] = curPos[coin]
      const pxRet = C[coin].close[i + 1] / C[coin].close[i] - 1
      const prev = i > 0 ? posByCoin[coin][i - 1] : 0
      const turnover = i === WARMUP ? Math.abs(curPos[coin]) : 0 // costs for rebalances handled below
      retsByCoin[coin][i] = curPos[coin] * pxRet - curPos[coin] * (C[coin].funding[i] / 8)
    }
  }
  // apply costs at rebalance points by scanning pos changes
  for (const coin of COINS) {
    let prev = 0
    for (let i = 0; i < n - 1; i += 1) {
      const pos = posByCoin[coin][i]
      if (i >= WARMUP && pos !== prev) {
        retsByCoin[coin][i] -= Math.abs(pos - prev) * COST_RATE
      }
      prev = pos
    }
  }
  return { posByCoin, retsByCoin }
}

function metrics(retsByCoin, start = WARMUP, end = times.length - 1) {
  const hours = end - start - 1
  if (hours <= 0) return null
  let equity = 100
  let peak = 100
  let worst = 0
  let totalTurnover = 0
  const pr = new Array(hours).fill(0)
  for (const coin of COINS) {
    const r = retsByCoin[coin]
    for (let k = 0; k < hours; k += 1) pr[k] += (r[start + k] ?? 0) / COINS.length
  }
  // count trades via positions is external; approximate not needed
  const rets = pr.map((x) => x * 100)
  for (const x of rets) {
    equity *= 1 + x / 100
    peak = Math.max(peak, equity)
    worst = Math.max(worst, ((peak - equity) / peak) * 100)
  }
  const mean = pr.reduce((a, b) => a + b, 0) / hours
  const variance = pr.reduce((a, b) => a + (b - mean) ** 2, 0) / hours
  const sd = Math.sqrt(variance)
  const sharpe = sd > 0 ? (mean / sd) * Math.sqrt(HOURS_PER_YEAR) : 0
  return { returnPct: Number((equity - 100).toFixed(2)), maxDD: Number(worst.toFixed(2)), sharpe: Number(sharpe.toFixed(2)) }
}

function countTrades(posByCoin) {
  let turns = 0
  for (const coin of COINS) {
    let prev = 0
    for (let i = WARMUP; i < times.length - 1; i += 1) {
      const p = posByCoin[coin][i]
      if (p !== prev) turns += Math.abs(p - prev)
      prev = p
    }
  }
  return turns
}

function scoreSeries(name, i) {
  const get = (coin, arr) => C[coin][arr]?.[i]
  const avg = (arr) => {
    const vals = COINS.map((c) => C[c][arr]?.[i]).filter((v) => v !== null && v !== undefined)
    return vals.length === 3 ? vals : null
  }
  if (name.startsWith('top')) {
    const W = name.includes('336') ? '336' : '168'
    const sm = name.includes('s24') ? '_s24' : ''
    const vals = COINS.map((c) => C[c][`zTop${W}${sm}`]?.[i])
    return Object.fromEntries(COINS.map((c, k) => [c, vals[k]]))
  }
  if (name === 'crowd3_168') {
    const top = avg('zTop168'), fund = avg('zFund168'), oi = avg('zOi24_168')
    if (!top) return {}
    return Object.fromEntries(COINS.map((c) => [c, 0.55 * C[c].zTop168[i] + 0.25 * C[c].zFund168[i] + 0.2 * C[c].zOi24_168[i]]))
  }
  if (name === 'crowd3_336') {
    const top = avg('zTop336'), fund = avg('zFund336'), oi = avg('zOi24_336')
    if (!top) return {}
    return Object.fromEntries(COINS.map((c) => [c, 0.55 * C[c].zTop336[i] + 0.25 * C[c].zFund336[i] + 0.2 * C[c].zOi24_336[i]]))
  }
  if (name === 'crowd4_168') {
    return Object.fromEntries(COINS.map((c) => [c, 0.45 * C[c].zTop168[i] - 0.2 * C[c].zRet168[i] + 0.2 * C[c].zFund168[i] + 0.15 * C[c].zOi72_168[i]]))
  }
  if (name === 'crowd4_336') {
    return Object.fromEntries(COINS.map((c) => [c, 0.45 * C[c].zTop336[i] - 0.2 * C[c].zRet336[i] + 0.2 * C[c].zFund336[i] + 0.15 * C[c].zOi72_336[i]]))
  }
  if (name === 'liq_fade') {
    return Object.fromEntries(COINS.map((c) => [c, C[c].zLiq168[i]]))
  }
  return {}
}

const variantDefs = []
for (const base of ['top_168', 'top_336', 'top_168_s24', 'top_336_s24', 'crowd3_168', 'crowd3_336', 'crowd4_168', 'crowd4_336']) {
  for (const entry of [0.5, 0.8, 1.0, 1.2]) {
    variantDefs.push({ name: `${base}_e${entry}`, base, entry, rebalanceHours: 24, direction: -1 })
    variantDefs.push({ name: `${base}_e${entry}_r48`, base, entry, rebalanceHours: 48, direction: -1 })
  }
}
for (const entry of [1.2, 1.5]) {
  variantDefs.push({ name: `liq_fade_e${entry}`, base: 'liq_fade', entry, rebalanceHours: 24, direction: 1 })
}

const results = []
for (const v of variantDefs) {
  const rule = (i) => {
    const s = scoreSeries(v.base, i)
    const out = {}
    for (const coin of COINS) {
      const val = s?.[coin]
      if (val === null || val === undefined) { out[coin] = 0; continue }
      let pos = 0
      if (v.direction === -1) {
        if (val >= v.entry) pos = -1
        else if (val <= -v.entry) pos = 1
      } else {
        if (val >= v.entry) pos = 1
        else if (val <= -v.entry) pos = -1
      }
      out[coin] = pos
    }
    return out
  }
  const { posByCoin, retsByCoin } = sim(rule, { rebalanceHours: v.rebalanceHours })
  const m = metrics(retsByCoin)
  const turns = countTrades(posByCoin)
  // also test-window metrics of fixed rules across the 8 test windows from prior script
  const testWindows = []
  let cursor = WARMUP
  while (cursor + 45 * DAY <= times.length) {
    const testStart = cursor + 30 * DAY
    const testEnd = testStart + 15 * DAY
    if (testEnd > times.length - 1) break
    testWindows.push({ testStart, testEnd, m: metrics(retsByCoin, testStart, testEnd) })
    cursor += 15 * DAY
  }
  const positive = testWindows.filter((w) => w.m && w.m.returnPct > 0).length
  let exposureSum = 0
  let exposureN = 0
  for (let i = WARMUP; i < times.length - 1; i += 1) {
    for (const coin of COINS) {
      exposureSum += posByCoin[coin][i]
      exposureN += 1
    }
  }
  const avgExposure = exposureSum / Math.max(exposureN, 1)
  results.push({ ...v, ...m, turns, avgExposure, positiveTestWindows: positive, testWindows: testWindows.length, windows: testWindows })
}
results.sort((a, b) => b.returnPct - a.returnPct)
console.log('\nTop daily-rebalance variants (full sample):')
for (const r of results.slice(0, 25)) {
  console.log(
    r.name.padEnd(26),
    'ret', String(r.returnPct).padStart(7) + '%',
    'sh', String(r.sharpe).padStart(5),
    'dd', String(r.maxDD).padStart(5) + '%',
    'turns', String(r.turns).padStart(4),
    'avgPos', r.avgExposure.toFixed(2),
    'posTest', r.positiveTestWindows + '/' + r.testWindows,
  )
}
console.log('\nWindow returns for top 8:')
for (const r of results.slice(0, 8)) {
  console.log(r.name.padEnd(26), r.windows.map((w) => w.m.returnPct.toFixed(2)).join(' '))
}

// Robustness: vary daily rebalance offset (0..23) for the leading candidates.
const robustNames = ['crowd4_336_e1.2', 'crowd3_336_e0.5', 'crowd4_168_e0.8', 'crowd3_168_e0.8', 'top_168_s24_e0.5', 'liq_fade_e1.2']
console.log('\nOffset robustness (daily rebalance offset 0..23):')
for (const base of robustNames) {
  const def = variantDefs.find((v) => v.name === base)
  if (!def) continue
  const outs = []
  for (let offset = 0; offset < 24; offset += 1) {
    const rule = (i) => {
      const s = scoreSeries(def.base, i)
      const out = {}
      for (const coin of COINS) {
        const val = s?.[coin]
        if (val === null || val === undefined) { out[coin] = 0; continue }
        out[coin] = val >= def.entry ? -1 : val <= -def.entry ? 1 : 0
      }
      return out
    }
    const { retsByCoin } = sim(rule, { rebalanceHours: def.rebalanceHours, offset })
    const m = metrics(retsByCoin)
    outs.push(m.returnPct)
  }
  const mean = outs.reduce((a, b) => a + b, 0) / outs.length
  console.log(base.padEnd(24), 'mean', mean.toFixed(2) + '%', 'min', Math.min(...outs).toFixed(2) + '%', 'max', Math.max(...outs).toFixed(2) + '%', 'positive', outs.filter((x) => x > 0).length + '/24')
}

// Monthly returns for the two leading candidates.
console.log('\nMonthly returns (compounded):')
for (const base of ['crowd4_336_e1.2', 'crowd3_336_e0.5']) {
  const def = variantDefs.find((v) => v.name === base)
  const rule = (i) => {
    const s = scoreSeries(def.base, i)
    const out = {}
    for (const coin of COINS) {
      const val = s?.[coin]
      if (val === null || val === undefined) { out[coin] = 0; continue }
      out[coin] = val >= def.entry ? -1 : val <= -def.entry ? 1 : 0
    }
    return out
  }
  const { retsByCoin } = sim(rule, { rebalanceHours: def.rebalanceHours })
  const byMonth = new Map()
  for (let i = WARMUP; i < times.length - 1; i += 1) {
    const key = new Date(times[i]).toISOString().slice(0, 7)
    let r = 0
    for (const coin of COINS) r += (retsByCoin[coin][i] ?? 0) / COINS.length
    if (!byMonth.has(key)) byMonth.set(key, 1)
    byMonth.set(key, byMonth.get(key) * (1 + r))
  }
  console.log(base.padEnd(24), [...byMonth.entries()].map(([m, eq]) => `${m}:${((eq - 1) * 100).toFixed(2)}%`).join(' '))
}

fs.writeFileSync(path.join(dataDir, 'positioning-daily-results.json'), JSON.stringify(results, null, 2))
