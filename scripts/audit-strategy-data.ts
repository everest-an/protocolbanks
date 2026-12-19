/**
 * Data audit for strategy research inputs.
 * Checks cached Gate candles/contract_stats and a fresh Hyperliquid 30d sample.
 */
import fs from "node:fs"
import path from "node:path"
import { loadMarketSeries } from "../lib/strategies/market-data"

const GATE_FILE =
  process.env.POSITIONING_DATA ||
  path.resolve(process.cwd(), ".data/positioning-research/gate-positioning-178d.json")

function report(name: string, issues: string[]) {
  console.log(`${issues.length === 0 ? "PASS" : "WARN"} ${name}${issues.length ? " | " + issues.slice(0, 8).join("; ") : ""}`)
}

function auditGate() {
  if (!fs.existsSync(GATE_FILE)) {
    report("Gate cached dataset", [`missing ${GATE_FILE}`])
    return
  }
  const raw = JSON.parse(fs.readFileSync(GATE_FILE, "utf8"))
  for (const coin of ["BTC", "ETH", "SOL"]) {
    const entry = raw.coins?.[coin]
    if (!entry) {
      report(`Gate ${coin}`, ["missing coin"])
      continue
    }
    const issues: string[] = []
    const bars = entry.candles as Array<Record<string, unknown>>
    const stats = entry.stats as Array<Record<string, unknown>>
    const times = bars.map((b) => Number(b.t))
    if (times.some((t, i) => i > 0 && t <= times[i - 1])) issues.push("candle timestamps not strictly increasing")
    const gaps = times.filter((t, i) => i > 0 && t - times[i - 1] > 3_600_001).length
    if (gaps > 0) issues.push(`${gaps} candle gaps >1h`)
    let badOhlc = 0
    for (const b of bars) {
      const o = Number(b.o), h = Number(b.h), l = Number(b.l), c = Number(b.c)
      if (![o, h, l, c].every(Number.isFinite) || h < Math.max(o, c) || l > Math.min(o, c) || h < l) badOhlc += 1
    }
    if (badOhlc) issues.push(`${badOhlc} invalid OHLC bars`)
    const statTimes = stats.map((s) => Number(s.time))
    if (statTimes.some((t, i) => i > 0 && t <= statTimes[i - 1])) issues.push("stat timestamps not strictly increasing")
    const statByHour = new Set(statTimes.map((t) => Math.round((t * 1000) / 3_600_000)))
    const missingStats = times.filter((t) => !statByHour.has(Math.round(t / 3_600_000))).length
    if (missingStats) issues.push(`${missingStats} candle hours without contract_stats`)
    let badFunding = 0
    for (const s of stats) {
      const f = Number(s.last_funding_rate)
      if (!Number.isFinite(f) || Math.abs(f) > 0.01) badFunding += 1
    }
    if (badFunding) issues.push(`${badFunding} extreme/non-finite funding values`)
    const liqFields = stats.filter((s) => Number.isFinite(Number(s.long_liq_usd)) && Number.isFinite(Number(s.short_liq_usd)) && Number(s.open_interest_usd) > 0).length
    if (liqFields < stats.length * 0.9) issues.push(`liquidation/OI fields sparse (${liqFields}/${stats.length})`)
    report(`Gate ${coin}: ${bars.length} bars / ${stats.length} stats`, issues)
  }
}

async function auditHyperliquid() {
  for (const coin of ["BTC", "ETH", "SOL"]) {
    try {
      const s = await loadMarketSeries(coin, 30)
      const issues: string[] = []
      if (s.bars.length < 24 * 25) issues.push(`short series (${s.bars.length})`)
      if (s.bars.some((b, i) => i > 0 && b.t <= s.bars[i - 1].t)) issues.push("timestamps not strictly increasing")
      const gaps = s.bars.filter((b, i) => i > 0 && b.t - s.bars[i - 1].t > 3_600_001).length
      if (gaps) issues.push(`${gaps} gaps >1h`)
      const missingFunding = s.bars.filter((b) => !Number.isFinite(b.funding)).length
      if (missingFunding) issues.push(`${missingFunding} non-finite funding`)
      const zeroFunding = s.bars.filter((b) => b.funding === 0).length
      if (zeroFunding > s.bars.length * 0.1) issues.push(`${zeroFunding} zero funding bars`)
      report(`Hyperliquid ${coin}: ${s.bars.length} bars`, issues)
    } catch (error) {
      report(`Hyperliquid ${coin}`, [error instanceof Error ? error.message : String(error)])
    }
  }
}

async function main() {
  auditGate()
  await auditHyperliquid()
}
main().catch((e) => { console.error(e); process.exit(1) })
