/**
 * Single source of truth for the guide catalogue: the /guides hub, the guide
 * Article schema (dateModified) and the sitemap dates all read from here.
 */
export interface GuideMeta {
  slug: string
  title: string
  description: string
  publishedAt: string
  updatedAt: string
}

export const GUIDES: GuideMeta[] = [
  {
    slug: "ai-crypto-trading",
    title: "AI Crypto Trading: A Builder's Guide to Agent Controls",
    description:
      "How AI agent trading works for builders: scoped keys, server-enforced caps, trading-only wallets and audit. Build with the Agent API; the cockpit is a demo.",
    publishedAt: "2026-08-25",
    updatedAt: "2026-12-11",
  },
  {
    slug: "is-ai-trading-safe",
    title: "Is AI Trading Safe? Trading-Only Permissions for Agents",
    description:
      "The real threat model for AI trading: model errors, prompt injection, key leaks and venue risk — and the controls that bound them. No strategy is risk-free.",
    publishedAt: "2026-08-25",
    updatedAt: "2026-12-11",
  },
  {
    slug: "hyperliquid-trading-bot",
    title: "Hyperliquid Trading Bot: Non-Custodial Agent Execution",
    description:
      "How to build a Hyperliquid trading bot with the Agent API: approveAgent trading-only rights, server-enforced caps, and audit. Bring your own strategy.",
    publishedAt: "2026-08-25",
    updatedAt: "2026-12-11",
  },
  {
    slug: "crypto-paper-trading",
    title: "Crypto Paper Trading: A Sandbox for Agent Builders",
    description:
      "Paper trading runs the same Agent API against real market data and simulated money. Test the policy, the refusals and the integration before going live.",
    publishedAt: "2026-08-25",
    updatedAt: "2026-12-11",
  },
  {
    slug: "best-ai-trading-bots",
    title: "Best AI Trading Bots: Non-Custodial Agent Controls",
    description:
      "How to evaluate AI trading bots and agent platforms: custody, withdrawal rights, server-enforced caps, audit and venue support. No return rankings.",
    publishedAt: "2026-08-25",
    updatedAt: "2026-12-11",
  },
  {
    slug: "what-is-hyperliquid",
    title: "What is Hyperliquid? The Venue Behind Agent Trading",
    description:
      "Hyperliquid for agent builders: a Layer 1 for perpetual futures with an on-chain order book and trading-only agent wallets — the first execution adapter.",
    publishedAt: "2026-08-25",
    updatedAt: "2026-12-11",
  },
  {
    slug: "ai-trading-strategies",
    title: "AI Trading Strategies: What an Agent Can Execute",
    description:
      "Momentum, funding carry and mean reversion are strategies the builder supplies. The control plane enforces the limits and audit; we do not sell returns.",
    publishedAt: "2026-08-25",
    updatedAt: "2026-12-11",
  },
  {
    slug: "trading-only-permissions",
    title: "Trading-Only Permissions: The Agent Wallet Boundary",
    description:
      "approveAgent separates trading rights from withdrawal rights. Why that boundary matters for AI agents, and how builders pair it with a server-enforced policy.",
    publishedAt: "2026-09-18",
    updatedAt: "2026-12-11",
  },
  {
    slug: "what-is-agent-commerce",
    title: "What is Agent Commerce? Agents That Buy, Sell and Pay",
    description:
      "Agent commerce in practice: services, quotes, orders, delivery proof and payer-signed payments under a server-enforced mandate. What is live and what is not.",
    publishedAt: "2026-12-27",
    updatedAt: "2026-12-27",
  },
  {
    slug: "agent-payment-mandates",
    title: "Agent Payment Mandates: Caps, Allowlists and Revoke",
    description:
      "How an agent mandate works: allowed operations, per-call and daily caps, coin allowlists, budgets, approvals and revoke — enforced server-side, not the model.",
    publishedAt: "2026-12-27",
    updatedAt: "2026-12-27",
  },
  {
    slug: "x402-vs-eip-3009",
    title: "x402 vs EIP-3009: How Agent Payments Settle",
    description:
      "x402 is the HTTP 402 payment flow; EIP-3009 is the payer-signed transfer authorization underneath it. How the two fit together and which one to use when.",
    publishedAt: "2026-12-27",
    updatedAt: "2026-12-27",
  },
]

export function getGuide(slug: string): GuideMeta | undefined {
  return GUIDES.find((guide) => guide.slug === slug)
}

export function formatGuideDate(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00.000Z`)
  if (Number.isNaN(date.getTime())) return isoDate
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date)
}
