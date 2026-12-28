#!/usr/bin/env node
/**
 * Daily X content generator for @0xPrococolBank (ProtocolBANKS).
 * Uses the LLM keys already in the repo .env.local. No X API needed.
 *
 * Usage:
 *   node x-daily-content.mjs [--dry-run] [--date 2026-12-22] [--pillar mandate]
 */
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const DIR = path.dirname(fileURLToPath(import.meta.url))
const OUT_DIR = path.join(DIR, "out")
const STATE_PATH = path.join(OUT_DIR, "x-daily-state.json")
fs.mkdirSync(OUT_DIR, { recursive: true })

// --- load .env.local (repo root) ---
function loadEnv(file) {
  const env = {}
  if (!fs.existsSync(file)) return env
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/)
    if (!m) continue
    let v = m[2].trim()
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
    env[m[1]] = v
  }
  return env
}
const env = loadEnv(path.resolve(DIR, "../../../.env.local"))
// OpenRouter credits are exhausted; DeepSeek key works. Override with --openrouter if needed.
const USE_OPENROUTER = process.argv.includes("--openrouter")
const API_KEY = USE_OPENROUTER
  ? env.OPENROUTER_API_KEY || env.LLM_API_KEY || ""
  : env.DEEPSEEK_API_KEY || env.LLM_API_KEY || env.OPENROUTER_API_KEY || ""
const BASE = (USE_OPENROUTER
  ? env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1"
  : env.DEEPSEEK_BASE_URL || "https://api.deepseek.com").replace(/\/+$/, "")
const MODEL = USE_OPENROUTER
  ? env.LLM_DEFAULT_MODEL || "deepseek/deepseek-v4-flash"
  : "deepseek-chat"
if (!API_KEY) {
  console.error("No LLM API key in .env.local")
  process.exit(1)
}

const args = process.argv.slice(2)
const dateArg = args.indexOf("--date") >= 0 ? args[args.indexOf("--date") + 1] : new Date().toISOString().slice(0, 10)
const pillarArg = args.indexOf("--pillar") >= 0 ? args[args.indexOf("--pillar") + 1] : null

const state = fs.existsSync(STATE_PATH) ? JSON.parse(fs.readFileSync(STATE_PATH, "utf8")) : { recent: [], usedPillars: {}, lastIndex: 0 }

const PILLARS = [
  {
    id: "mandate",
    theme: "The mandate layer",
    facts:
      "The mandate lives on the API key: allowed operations, per-call cap, daily cap, coin allowlist. The server checks it before an order/payment. A 403 is final; the model cannot widen it. Example: $5,000 request against a $100 per-call cap returns 403 and the money never moves.",
  },
  {
    id: "commerce",
    theme: "Commerce is not a transfer",
    facts:
      "Agent commerce order lifecycle: quote → accept → deliver proof → pay → complete. The order binds seller, amount, token, delivery terms and a termsHash. Payment carries the orderId. Delivery proof stays with the order. No escrow live yet; direct, non-custodial payment.",
  },
  {
    id: "x402",
    theme: "x402 / payer-signed payments",
    facts:
      "Payments are non-custodial: the buyer signs an EIP-3009 authorization, the relayer submits gas; or agents pay over x402 (HTTP 402). The platform never holds the balance. Cards are coming soon, not live.",
  },
  {
    id: "trading",
    theme: "Trading-only wallet",
    facts:
      "Trading runs through a Hyperliquid agent wallet with trading-only rights: it can place and cancel orders, never withdraw. Per-order cap, daily cap, coin allowlist. Worst case is the budget you funded, not the account. Not a fund, not a strategy, not a bank.",
  },
  {
    id: "mcp",
    theme: "MCP / build with an agent",
    facts:
      "Hosted MCP server exposes 23 tools: discover services, quotes, accept quote, deliver proof, list orders, reputation, payments, trading. Sandbox gives two disposable keys and a live $1 quote with no wallet: protocolbanks.com/sandbox. Start there; no token, no airdrop.",
  },
  {
    id: "refusal",
    theme: "The Refusal Board / 403 as content",
    facts:
      "A clean 403 is the best demo: the model asked for $5,000, the server said no. Send real refusal screenshots. We feature the clearest one weekly. No fake volume, no invented logs.",
  },
  {
    id: "category",
    theme: "Agent economy / why controls matter",
    facts:
      "Agents can browse, reason and call APIs; the missing layer is permission, delivery proof and audit. A prompt is not a spending limit. The control plane is the boring part: caps, allowlists, receipts, revocation. Don't sell no-limit; sell limits that hold.",
  },
  {
    id: "builder",
    theme: "Builders / culture / light",
    facts:
      "Builders Hub live at protocolbanks.com/builders: the Agent Mandate Challenge (commerce, x402, trading guardrails, MCP tracks), Questboard Season 1 (quests are reputation only), Builder Ladder (Builder → Shipper → Refuser → Founding Builder), a 21-Day Builder Streak with monthly Mandate Badges, and the Builder Path (KOC) with Weekly Community Picks every Friday. Rewards: featured build, 30-min mandate review, roles and design-partner fast-track application. No token, no airdrop, no cash value or passive income. We'd rather feature a clean refusal than a fake volume chart.",
  },
]

const used = state.usedPillars || {}
let pillar
if (pillarArg) {
  pillar = PILLARS.find((p) => p.id === pillarArg) || PILLARS[0]
} else {
  const day = new Date(`${dateArg}T12:00:00Z`).getUTCDay()
  // rotate by least used, with a small weekday bias
  const sorted = [...PILLARS].sort((a, b) => (used[a.id] || 0) - (used[b.id] || 0))
  pillar = sorted[day % sorted.length] || sorted[0]
}

const recent = (state.recent || []).slice(-20).map((p) => `- ${p.text}`).join("\n")

const system = `You write original X posts for @0xPrococolBank (brand name: ProtocolBANKS), the control plane for agent commerce. One key, server-enforced mandate across commerce, payments and trading; cards are coming soon, escrow is not live.

You study the best developer-marketing accounts on X (Coinbase Developer Platform, Cloudflare Developers, LangChain, Vercel, Hyperliquid, Base, Anthropic) — their clarity, specificity, dry humor and respect for builders — but you never copy or impersonate them.

VOICE
- Technical, concise, honest, a little dry. No hype, no emoji spam.
- Hook in the first 8 words; topic named in the first 10 words.
- Use concrete nouns: x402, EIP-3009, MCP, USDC, Hyperliquid, Claude, Cursor, LangChain, Vercel AI SDK, USDC.
- 2-4 short lines of reader value, 1 proof line or concrete number, 1 CTA/question.
- Write for "would someone DM this to a friend?" and "would someone follow for more?"
- ≤280 characters. No URL in the main post (link goes in reply/bio). Every post MUST include 1-2 relevant hashtags at the end (e.g. #AIAgents, #x402, #MCP, #Hyperliquid, #AgentPayments). Max 1 emoji.
- No blacklisted AI phrasing: "It's not X, it's Y", "No X, no Y", "The result?", "In today's world", "game-changer", "unlock", "revolutionary", "supercharge", "let's dive in".
- Never invent users, volume, revenue or customers. Never say no-limit, whitelist, guaranteed returns, token, airdrop or passive income. Never say cards or escrow are live. Trading can lose the entire budget.

Return JSON only:
{"topic":"short topic","posts":[{"text":"...","why":"why it works in one line"}]}
Generate 3 distinct candidates for the theme.`;

const user = `Date: ${dateArg}
Theme: ${pillar.theme} (${pillar.id})
Facts you may use (only real facts, do not add claims): ${pillar.facts}

Recent posts (do not repeat angles or wording):
${recent || "(none yet)"}

Write 3 candidates. Keep each under 270 characters so it has margin. No links. Every candidate MUST include at least one hashtag (1-2 relevant # tags).`;

const res = await fetch(`${BASE}/chat/completions`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Authorization: `Bearer ${API_KEY}`,
  },
  body: JSON.stringify({
    model: MODEL,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    temperature: 0.85,
    max_tokens: 1600,
    response_format: { type: "json_object" },
  }),
})
if (!res.ok) {
  console.error("LLM error", res.status, (await res.text()).slice(0, 500))
  process.exit(1)
}
const data = await res.json()
const raw = data.choices?.[0]?.message?.content || ""
if (!raw) console.error("EMPTY_CONTENT", JSON.stringify(data).slice(0, 1500))
let parsed
try {
  const jsonText = raw.replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim()
  parsed = JSON.parse(jsonText)
} catch {
  console.error("Could not parse JSON (len=" + raw.length + "):\n", raw.slice(0, 1500))
  process.exit(1)
}

const HASHTAG_BY_PILLAR = {
  mandate: "#AIAgents",
  commerce: "#AgentCommerce",
  x402: "#x402",
  trading: "#Hyperliquid",
  mcp: "#MCP",
  refusal: "#AIAgents",
  category: "#AIAgents",
  builder: "#Builders",
}

// Every post must carry at least one hashtag; never trust the model alone.
function ensureHashtag(text, pillarId) {
  if (/#[A-Za-z0-9_]+/.test(text)) return text
  const tag = HASHTAG_BY_PILLAR[pillarId] || "#AIAgents"
  const candidate = `${text.trimEnd()} ${tag}`
  if (candidate.length <= 280) return candidate
  const suffix = ` ${tag}`
  return `${text.trimEnd().slice(0, Math.max(0, 280 - suffix.length)).trimEnd()}${suffix}`
}

const candidates = (parsed.posts || [])
  .filter((p) => p.text)
  .map((p) => ({ ...p, text: ensureHashtag(p.text, pillar.id) }))
  .filter((p) => p.text.length <= 280)
if (!candidates.length) {
  console.error("No valid candidates:\n", raw.slice(0, 1200))
  process.exit(1)
}
const chosen = candidates[0]
const result = {
  date: dateArg,
  pillar: pillar.id,
  theme: pillar.theme,
  chosen: chosen.text,
  why: chosen.why,
  candidates: candidates.map((c) => ({ text: c.text, length: c.text.length, why: c.why })),
  generatedAt: new Date().toISOString(),
}
fs.writeFileSync(path.join(OUT_DIR, `daily-${dateArg}.json`), JSON.stringify(result, null, 2), "utf8")

if (!args.includes("--dry-run")) {
  state.recent = [...(state.recent || []), { date: dateArg, pillar: pillar.id, text: chosen.text }].slice(-60)
  state.usedPillars = { ...(state.usedPillars || {}), [pillar.id]: ((state.usedPillars || {})[pillar.id] || 0) + 1 }
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2), "utf8")
}

console.log(`\n[${pillar.id}] ${dateArg} · ${chosen.text.length} chars\n`)
console.log(chosen.text)
console.log("\nCandidates:")
for (const c of result.candidates) console.log(`- (${c.length}) ${c.text}`)
