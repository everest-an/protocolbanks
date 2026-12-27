import type { Metadata } from "next"
import { OG_IMAGE } from "@/lib/seo"
import { GuideArticle } from "@/components/guides/guide-article"

const TITLE = "x402 vs EIP-3009: How Agent Payments Settle"
const DESCRIPTION =
  "x402 is the HTTP 402 payment flow; EIP-3009 is the payer-signed transfer authorization underneath it. How the two fit together and which one to use when."

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "https://www.protocolbanks.com/guides/x402-vs-eip-3009" },
  openGraph: {
    images: [OG_IMAGE],
    title: TITLE,
    description: DESCRIPTION,
  },
}

const SECTIONS = [
  {
    heading: "Two layers, not two rivals",
    paragraphs: [
      "x402 and EIP-3009 are often compared as if you had to pick one. They sit at different layers. x402 is an HTTP-level flow: a server answers 402 Payment Required with the price and terms, and the client pays and retries the request. EIP-3009 is a token standard: the payer signs a transferWithAuthorization that moves its own USDC without a separate approve transaction.",
      "In practice the flow uses both. The 402 response drives the negotiation; the signed EIP-3009 authorization (submitted by a relayer) is how the value actually moves.",
    ],
  },
  {
    heading: "What EIP-3009 gives you",
    paragraphs: [
      "An EIP-3009 authorization is typed data the payer signs: from, to, value, validAfter, validBefore and a random nonce. The platform validates the signature against the payer, the recipient, the amount and the time window, then a relayer submits it and pays gas. The funds leave the payer's own USDC balance; the platform never holds them.",
      "Because the nonce is consumed on-chain, an authorization cannot be replayed — a second submission of the same nonce is rejected. In the Agent API, POST /api/v1/agent/pay accepts a signed authorization, and GET /api/v1/agent/commerce/orders payment binding checks that the seller, amount, token and chain match the order before marking it paid after confirmation.",
    ],
  },
  {
    heading: "What x402 gives you",
    paragraphs: [
      "x402 turns any HTTP endpoint into a paid endpoint. A seller that wants to charge per call returns 402 with the price and payment terms; the client pays and repeats the request with proof of payment. That makes it a natural fit for machine-to-machine API calls — including paid model calls: POST /api/v1/agent/llm can settle a call on Base through an X-Payment x402 proof instead of a prepaid balance.",
      "The payment proof is verified, not trusted: an earlier audit found a paywall that accepted any 64-hex string and it was fixed by verifying settlement on-chain. x402 settles the payment; it does not judge whether the service was good.",
    ],
  },
  {
    heading: "Which one to use when",
    paragraphs: [
      "Use an EIP-3009 authorization when the agent is paying a specific counterparty for an order — a direct transfer you want bound to the seller, amount and terms. Use x402 when you are paying for an API call or a metered service on the spot. Invoices are a request for payment, settled when the payer calls /agent/pay; swaps return a quote only and the agent's own wallet signs.",
      "Not every token supports EIP-3009. On chains or tokens that do not (or for non-EVM destinations), the payment intent stays prepare-only — the API tells you it cannot execute rather than pretending to.",
    ],
  },
]

const FAQ = [
  {
    q: "Is x402 a blockchain?",
    a: "No. x402 is an HTTP payment-required protocol: a 402 response carries the price and terms, and the client pays and retries. The settlement leg uses a token transfer such as an EIP-3009 authorization on EVM USDC.",
  },
  {
    q: "Does x402 require EIP-3009?",
    a: "x402 is the negotiation and proof flow. On EVM USDC the usual settlement path is a payer-signed EIP-3009 authorization submitted by a relayer; the platform verifies the settlement on-chain rather than trusting a string.",
  },
  {
    q: "Can an authorization be reused or replayed?",
    a: "No. EIP-3009 consumes the nonce on-chain and the API rejects a nonce that was already submitted; the authorization also carries validAfter and validBefore so an old signature expires.",
  },
]

export default function Page() {
  return (
    <GuideArticle
      slug="x402-vs-eip-3009"
      title={TITLE}
      lead="x402 is the HTTP 402 payment flow; EIP-3009 is the payer-signed transfer authorization underneath it. Here is how the two layers fit together and which one each job needs."
      sections={SECTIONS}
      faq={FAQ}
    />
  )
}
