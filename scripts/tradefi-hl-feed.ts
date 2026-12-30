/**
 * H1 独立行情喂价进程：Hyperliquid 主网公开行情（只读、免费、无签名）→ paper_sim。
 * 复用旧交易舱行情语义（lib/trading/hyperliquid.ts 同端点同字段，midPx ?? markPx；
 * network.ts 单一真源）；绕过其 30s 缓存以保tick新鲜度，轮询+指数退避。
 * 降级纪律：拉价失败不得造价新——零插入，状态如实落 paper_sim.feed_status。
 * 手动报价通道不受影响（psql 直插 market_ticks 仍可用于测试回放）。
 *
 * 运行：DATABASE_URL=... tsx -r tsconfig-paths/register scripts/tradefi-hl-feed.ts
 * 环境变量：TRADEFI_HL_FEED_URL（默认 mainnet info，可指向死端点做断网实测）、
 *           TRADEFI_HL_FEED_COINS（默认 "BTC"）、TRADEFI_HL_FEED_INTERVAL_MS（默认 10000）
 */
import { Pool } from 'pg'
import { getHyperliquidNetworkConfig } from '../lib/trading/network'

const infoUrl = process.env.TRADEFI_HL_FEED_URL || getHyperliquidNetworkConfig().infoUrl
const coins = (process.env.TRADEFI_HL_FEED_COINS || 'BTC').split(',').map(s => s.trim()).filter(Boolean)
const intervalMs = Number(process.env.TRADEFI_HL_FEED_INTERVAL_MS || 10000)
const BASE_BACKOFF_MS = 2000, MAX_BACKOFF_MS = 60000
const SCALE = 1000000n // 引擎价标度：100000 USDT/BTC → 100000000000（与既有 tick 一致）

const dbUrl = [process.env.TRADEFI_DATABASE_URL, process.env.DIRECT_DATABASE_URL, process.env.DATABASE_URL]
  .map((value) => value?.trim())
  .find((value): value is string => Boolean(value && /^postgres(ql)?:\/\//i.test(value)))
if (!dbUrl) { console.error('TRADEFI_DATABASE_URL or DIRECT_DATABASE_URL required (direct postgres URL)'); process.exit(2) }
const pool = new Pool({ connectionString: dbUrl })

function parsePriceUnits(raw: string): bigint {
  // 十进制字符串 → 1e6 整数单位；超 6 位小数截断（floor），无浮点。
  const [int, frac = ''] = raw.split('.')
  const f = (frac + '000000').slice(0, 6)
  return BigInt(int) * SCALE + BigInt(f)
}

async function fetchMid(coin: string): Promise<{ priceUnits: bigint; raw: string }> {
  const res = await fetch(infoUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'metaAndAssetCtxs' }),
    signal: AbortSignal.timeout(10000),
  })
  if (!res.ok) throw new Error(`HL info ${res.status}`)
  // 响应为 2-tuple：[{universe:[...]}, [ctxs...]]，ctxs 与 universe 同序（旧模块同款语义）
  const [metaObj, ctxs] = (await res.json()) as [{ universe: { name: string }[] }, Record<string, string>[]]
  const idx = metaObj.universe.findIndex(a => a.name === coin)
  if (idx < 0) throw new Error(`coin ${coin} not in HL universe`)
  const mid = ctxs[idx]?.midPx, mark = ctxs[idx]?.markPx
  const raw = mid ?? mark
  if (!raw) throw new Error(`no midPx/markPx for ${coin}`)
  return { priceUnits: parsePriceUnits(raw), raw }
}

async function mark(state: 'live' | 'degraded' | 'stopped', err: string | null, failures: number, observed: Date | null) {
  await pool.query(
    `INSERT INTO paper_sim.feed_status(id,state,source,coins,last_ok_at,last_error,consecutive_failures,updated_at)
     VALUES (true,$1,'hl_mainnet',$2,$3,$4,$5,now())
     ON CONFLICT (id) DO UPDATE SET state=$1, coins=$2,
       last_ok_at=COALESCE($3, paper_sim.feed_status.last_ok_at),
       last_error=$4, consecutive_failures=$5, updated_at=now()`,
    [state, coins, observed, err, failures],
  )
}

let failures = 0, running = true, timer: NodeJS.Timeout | null = null
process.on('SIGINT', onStop); process.on('SIGTERM', onStop)
async function onStop() {
  running = false
  if (timer) clearTimeout(timer)
  try { await mark('stopped', null, 0, null) } finally { process.exit(0) }
}

async function tick() {
  if (!running) return
  const observed = new Date()
  try {
    const prices = await Promise.all(coins.map(async c => ({ coin: c, ...(await fetchMid(c)) })))
    const ids: string[] = []
    for (const p of prices) {
      const tickId = `hl:${p.coin}:${observed.getTime()}`
      await pool.query('INSERT INTO paper_sim.market_ticks(price_units,observed_at) VALUES ($1,$2)', [p.priceUnits, observed])
      // 报价行带 hl_mainnet 来源与时间戳（费锁链可溯源；与引擎 ensureQuote 的 sim-engine 报价并存）
      await pool.query('INSERT INTO paper_sim.quotes(id,price_units,source,observed_at) VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING', [tickId, p.priceUnits, 'hl_mainnet', observed])
      ids.push(`${tickId}=${p.priceUnits}`)
    }
    failures = 0
    await mark('live', null, 0, observed)
    console.log(new Date().toISOString(), 'tick', ids.join(' '))
  } catch (e) {
    failures += 1
    const msg = e instanceof Error ? e.message : String(e)
    await mark('degraded', msg, failures, null)
    console.error(new Date().toISOString(), 'degraded', `failures=${failures}`, msg)
  }
  if (running) {
    const delay = failures === 0 ? intervalMs : Math.min(BASE_BACKOFF_MS * 2 ** failures, MAX_BACKOFF_MS)
    timer = setTimeout(tick, delay)
  }
}

mark('degraded', 'starting', 0, null).then(() => {
  console.log(new Date().toISOString(), `feed start url=${infoUrl} coins=${coins.join(',')} interval=${intervalMs}ms`)
  tick()
})
