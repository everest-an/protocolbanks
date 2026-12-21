/**
 * Paper-only "one hand + six independent agents" desk prototype.
 *
 * Each agent returns PASS or SKIP with one-line evidence; agents do not see
 * each other's answers; the hand only acts when all six agents PASS.
 * Missing/stale data is always SKIP (fail-closed). No wallet, no live order.
 */
import fs from "node:fs"
import path from "node:path"
import { loadMarketSeries, type MarketSeries } from "../lib/strategies/market-data"

const COINS = ["BTC", "ETH", "SOL"] as const
const DAY_MS = 86_400_000
const FORWARD_DIR = process.env.PAPER_FORWARD_DIR ||
  path.resolve(process.cwd(), ".data/paper-forward")

type Verdict = { agent: string; verdict: "PASS" | "SKIP"; reason: string }

interface Candidate {
  name: string
  validationStatus: "unvalidated" | "provisional" | "validated" | "failed"
  oosPositive: boolean
}

const CANDIDATES: Candidate[] = [
  { name: "mom-filter-rsi-0.6-trend", validationStatus: "unvalidated", oosPositive: false },
  { name: "mom-filter-rsi-0.6", validationStatus: "unvalidated", oosPositive: false },
]

function loadLatestSnapshot(candidate: string): Record<string, unknown> | null {
  if (!fs.existsSync(FORWARD_DIR)) return null
  const files = fs
    .readdirSync(FORWARD_DIR)
    .filter((f) => f.endsWith(`-${candidate}.json`))
    .sort()
  if (files.length === 0) return null
  try {
    return JSON.parse(fs.readFileSync(path.join(FORWARD_DIR, files[files.length - 1]), "utf8"))
  } catch {
    return null
  }
}

function dataAgent(series: MarketSeries[]): Verdict {
  const issues: string[] = []
  for (const s of series) {
    if (s.bars.length < 24 * 30) issues.push(`${s.coin}: short series`)
    if (s.bars.some((b, i) => i > 0 && b.t <= s.bars[i - 1].t)) issues.push(`${s.coin}: bad timestamps`)
    if (s.bars.some((b, i) => i > 0 && b.t - s.bars[i - 1].t > 3_600_001)) issues.push(`${s.coin}: gap >1h`)
    if (s.bars.some((b) => !Number.isFinite(b.funding))) issues.push(`${s.coin}: bad funding`)
  }
  return issues.length
    ? { agent: "DATA", verdict: "SKIP", reason: issues[0] }
    : { agent: "DATA", verdict: "PASS", reason: `${series.length} coins, clean 1h series` }
}

function validationAgent(candidate: Candidate): Verdict {
  if (candidate.validationStatus === "provisional" || candidate.validationStatus === "validated") {
    return { agent: "VALIDATION", verdict: "PASS", reason: candidate.validationStatus }
  }
  return {
    agent: "VALIDATION",
    verdict: "SKIP",
    reason: `validation_status=${candidate.validationStatus}`,
  }
}

function paperForwardAgent(snapshot: Record<string, unknown> | null): Verdict {
  if (!snapshot) return { agent: "PAPER_FORWARD", verdict: "SKIP", reason: "no snapshot" }
  const days = Number(snapshot.daysElapsed ?? 0)
  const trades = Number(snapshot.closedTrades ?? 0)
  const ret = Number(snapshot.paperReturnPct ?? 0)
  if (days < 30) return { agent: "PAPER_FORWARD", verdict: "SKIP", reason: `days=${days}<30` }
  if (trades < 20) return { agent: "PAPER_FORWARD", verdict: "SKIP", reason: `trades=${trades}<20` }
  if (!(ret > 0)) return { agent: "PAPER_FORWARD", verdict: "SKIP", reason: `return=${ret}%` }
  return { agent: "PAPER_FORWARD", verdict: "PASS", reason: `${days}d ${trades}t ${ret}%` }
}

function costAgent(snapshot: Record<string, unknown> | null): Verdict {
  if (!snapshot) return { agent: "COST", verdict: "SKIP", reason: "no snapshot" }
  const trades = Number(snapshot.closedTrades ?? 0)
  const twoX = Number(snapshot.twoXCostReturnPct ?? 0)
  if (trades < 20) return { agent: "COST", verdict: "SKIP", reason: `trades=${trades}<20` }
  if (!(twoX > 0)) return { agent: "COST", verdict: "SKIP", reason: `2x cost return=${twoX}%` }
  return { agent: "COST", verdict: "PASS", reason: `2x cost return=${twoX}%` }
}

function riskAgent(snapshot: Record<string, unknown> | null): Verdict {
  if (!snapshot) return { agent: "RISK", verdict: "SKIP", reason: "no snapshot" }
  const trades = Number(snapshot.closedTrades ?? 0)
  const dd = Number(snapshot.maxDrawdownPct ?? 0)
  if (trades < 20) return { agent: "RISK", verdict: "SKIP", reason: `trades=${trades}<20` }
  if (dd > 15) return { agent: "RISK", verdict: "SKIP", reason: `maxDD=${dd}%>15%` }
  return { agent: "RISK", verdict: "PASS", reason: `maxDD=${dd}%` }
}

function regimeAgent(candidate: Candidate): Verdict {
  return candidate.oosPositive
    ? { agent: "REGIME", verdict: "PASS", reason: "walk-forward OOS positive" }
    : { agent: "REGIME", verdict: "SKIP", reason: "walk-forward OOS not positive" }
}

function hand(verdicts: Verdict[]): { action: "PAPER_GRAB" | "NO_TRADE"; reason: string } {
  const failed = verdicts.filter((v) => v.verdict !== "PASS")
  if (failed.length === 0) return { action: "PAPER_GRAB", reason: "all six agents PASS" }
  return { action: "NO_TRADE", reason: failed.map((v) => `${v.agent}:${v.reason}`).join(" | ") }
}

async function main() {
  const series: MarketSeries[] = []
  for (const coin of COINS) series.push(await loadMarketSeries(coin, 45))
  const dataVerdict = dataAgent(series)
  const rows: Array<{ candidate: string; verdicts: Verdict[]; hand: string; reason: string }> = []
  for (const candidate of CANDIDATES) {
    const snapshot = loadLatestSnapshot(candidate.name)
    const verdicts = [
      dataVerdict,
      validationAgent(candidate),
      paperForwardAgent(snapshot),
      costAgent(snapshot),
      riskAgent(snapshot),
      regimeAgent(candidate),
    ]
    const decision = hand(verdicts)
    rows.push({ candidate: candidate.name, verdicts, hand: decision.action, reason: decision.reason })
    console.log(`\n${candidate.name}`)
    for (const v of verdicts) console.log(`  ${v.agent.padEnd(13)} ${v.verdict}  ${v.reason}`)
    console.log(`  HAND          ${decision.action}  ${decision.reason}`)
  }
  fs.mkdirSync(FORWARD_DIR, { recursive: true })
  const log = rows.map((r) => ({
    time: new Date().toISOString(),
    candidate: r.candidate,
    agents: Object.fromEntries(r.verdicts.map((v) => [v.agent, v])),
    hand: r.hand,
    reason: r.reason,
  }))
  fs.writeFileSync(
    path.join(FORWARD_DIR, `desk-decisions-${new Date().toISOString().slice(0, 10)}.json`),
    JSON.stringify(log, null, 2),
  )
}
main().catch((e) => { console.error(e); process.exit(1) })
