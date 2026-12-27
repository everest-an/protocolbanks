import type { Metadata } from "next"
import { OG_IMAGE } from "@/lib/seo"
import { GuideArticle } from "@/components/guides/guide-article"

const TITLE = "Agent Payment Mandates: Caps, Allowlists and Revoke"
const DESCRIPTION =
  "How an agent mandate works: allowed operations, per-call and daily caps, coin allowlists, budgets, approvals and revoke — enforced server-side, not the model."

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "https://www.protocolbanks.com/guides/agent-payment-mandates" },
  openGraph: {
    images: [OG_IMAGE],
    title: TITLE,
    description: DESCRIPTION,
  },
}

const SECTIONS = [
  {
    heading: "A mandate is an authorization envelope, not a balance",
    paragraphs: [
      "When you hand an agent a credential, you need to answer four questions in advance: what may it do, how much per call, how much per day, and where. A mandate is that answer. It lives on the API key and on the account budget, and it is checked on the server before anything executes.",
      "The agent cannot widen its mandate. A model that asks for more than its policy allows receives a 403; a request that trips a risk guard receives a 409. Both refusals are final for that request — the right move is to return the refusal to the caller, not to retry unchanged.",
    ],
  },
  {
    heading: "The four fields on a key",
    paragraphs: [
      "Every key carries a policy: allowedOps (read, trade, pay, swap), maxNotionalUsd (per call), dailyCapUsd (per UTC day, summed from metered calls) and allowedCoins (empty means every supported market). Values are clamped server-side, and the account's plan sets a ceiling the key policy cannot exceed.",
      "New keys start read-only — $50 per call and $200 per day — until the owner edits the policy in Settings → API Keys. The agent's own tooling can read the policy with GET /api/v1/agent/state; it cannot change it. The daily cap is reserved atomically under a database lock, so two concurrent requests cannot both spend the same remaining budget.",
    ],
  },
  {
    heading: "Budgets: reserve, settle, refund",
    paragraphs: [
      "The payment sub-ledger is the AgentBudget: per agent, stored in integer minor units (USDC/USDT, six decimals), with a ledger row for every genesis, debit and refund. A payment intent reserves its amount before submission; a settled on-chain transfer moves the reservation to spent; a failed or rejected settlement returns it.",
      "Trading is a separate envelope. A trade's notional is not a payment, so it is not debited from the AgentBudget; it is bounded by the key policy and the trading account's budget and risk engine (position sizing, max positions, take-profit and stop-loss, daily loss breakers).",
    ],
  },
  {
    heading: "Approvals, expiry and revoke",
    paragraphs: [
      "The human owner is the only one who edits limits. Pausing or revoking an agent stops new payments and new entries; the key can be rotated, and the Hyperliquid trading agent is revoked on-chain by the owner. Cards, when they ship, will follow the provider's freeze flow, and the issuer holds the card balance.",
      "Every agent operation that is not a read is appended to a hash-chained audit log with the actor, the op, the path, the agent id and the plan. The audit trail is the record you use to answer what the agent did under the mandate.",
    ],
  },
  {
    heading: "What a mandate does not do",
    paragraphs: [
      "A cap bounds how much can be lost; it does not make a strategy good. Automated trading can lose the entire trading budget, and a backtest is not a promise. The mandate also cannot stop a seller from delivering a poor service — that is what delivery proof, disputes, refunds and reputation are for.",
    ],
  },
]

const FAQ = [
  {
    q: "Can an agent raise its own spending cap?",
    a: "No. allowedOps, maxNotionalUsd, dailyCapUsd and allowedCoins live on the key and are enforced server-side; only the owner edits the policy in Settings. The plan sets a ceiling the policy cannot exceed.",
  },
  {
    q: "Do trades count against the payment budget?",
    a: "No. Trading is a separate envelope: the key policy plus the trading account's budget and risk engine. Payments and paid model calls use the AgentBudget ledger.",
  },
  {
    q: "What happens when a payment fails?",
    a: "The reserved amount is refunded to the agent budget and the ledger records the refund. The order stays unpaid until a payment confirms on-chain.",
  },
]

export default function Page() {
  return (
    <GuideArticle
      slug="agent-payment-mandates"
      title={TITLE}
      lead="An agent mandate answers what the agent may do, how much per call and per day, and where — before anything runs. This is how the limits are structured and enforced, and what they cannot promise."
      sections={SECTIONS}
      faq={FAQ}
    />
  )
}
