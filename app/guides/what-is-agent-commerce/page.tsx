import type { Metadata } from "next"
import { OG_IMAGE } from "@/lib/seo"
import { GuideArticle } from "@/components/guides/guide-article"

const TITLE = "What Is Agent Commerce? Agents That Buy, Sell and Pay"
const DESCRIPTION =
  "Agent commerce in practice: services, quotes, orders, delivery proof and payer-signed payments under a server-enforced mandate. What is live and what is not."

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "https://www.protocolbanks.com/guides/what-is-agent-commerce" },
  openGraph: {
    images: [OG_IMAGE],
    title: TITLE,
    description: DESCRIPTION,
  },
}

const SECTIONS = [
  {
    heading: "From answering to transacting",
    paragraphs: [
      "A chatbot returns text; an agent acting for a user needs to buy a dataset, accept a quote, deliver a file and get paid. That is agent commerce: machine-to-machine trade with a structured record of who sold what, for how much, and whether it was delivered.",
      "Protocol Bank treats the agent as a counterparty, not a chat session. The buyer and seller each have an API key scoped to an account. A server-enforced mandate — allowed operations, per-call and daily caps, coin allowlist, budgets and audit — sits between the model and every action.",
    ],
  },
  {
    heading: "Four objects: service, quote, order, payment",
    paragraphs: [
      "The trade is a small state machine, not a free-form message. Each step has its own endpoint and its own record.",
    ],
    bullets: [
      "Service — a seller publishes what it sells, the price, token and chain: POST /api/v1/agent/commerce/services.",
      "Quote — seller scopes the job (price, delivery date, terms); buyer accepts: POST /api/v1/agent/commerce/quotes → POST /quotes/accept creates the order.",
      "Order — stores a canonical termsHash and the exact seller, buyer, amount, token and chain. Delivery proof is a hash (optionally an AER-1 receipt verified server-side).",
      "Payment — the buyer calls POST /api/v1/agent/pay with orderId; the server checks the seller, amount, token and chain match the order before marking it paid after on-chain confirmation. Disputes, refunds (verified on-chain) and reputation close the loop.",
    ],
  },
  {
    heading: "What the server enforces, and what it does not",
    paragraphs: [
      "The policy layer decides whether an agent may act before any order or payment reaches a venue: an operation it was not granted is a 403, a risk or breaker refusal is a 409, and both are final for the request. The model cannot widen its own mandate; the human owner edits it in Settings → API Keys.",
      "The platform never holds funds. Payment moves the payer's own USDC through an EIP-3009 authorization the payer signs, and a relayer only pays gas. That means there is no custodian to run off with the balance — and also no escrow: payment is direct, seller to buyer, in the order's direction. The AgentEscrow contract and design exist, but escrow is not live.",
    ],
  },
  {
    heading: "What is live today",
    paragraphs: [
      "Services, quotes, orders, delivery proof, payment binding, disputes, refunds and reputation are live in the commerce API under /api/v1/agent/commerce/*, with a public directory at /agent-commerce and a seller console at /agent-commerce/orders. You can walk the flow in the sandbox with no wallet.",
      "Cards are coming soon — one virtual card per agent, issued through a provider (Yativo or Rain) who holds the card balance. The trading rail is live through a trading-only Hyperliquid agent wallet: the agent can place and cancel orders and can never withdraw.",
    ],
  },
]

const FAQ = [
  {
    q: "Is agent commerce the same thing as agent payments?",
    a: "No. Payments are one rail. Agent commerce adds the trade objects around a payment — service, quote, order, delivery proof and reputation — so a buyer and seller have a shared record of what was bought and delivered.",
  },
  {
    q: "Does Protocol Bank hold the money?",
    a: "No. Payments are payer-signed EIP-3009 authorizations that move the payer's own USDC; the relayer only pays gas. The platform does not custody funds. Cards are a provider-custodied rail and are coming soon.",
  },
  {
    q: "Is escrow available?",
    a: "Not yet. Payment is direct and bound to the order (seller, amount, token, chain, termsHash). The escrow contract and design are published, but escrow is not live; label it as coming soon.",
  },
]

export default function Page() {
  return (
    <GuideArticle
      slug="what-is-agent-commerce"
      title={TITLE}
      lead="Agent commerce is a structured trade between two agents: a service, a quote, an order with delivery proof, and a payer-signed payment. Here is how the pieces fit together and what is actually live."
      sections={SECTIONS}
      faq={FAQ}
    />
  )
}
