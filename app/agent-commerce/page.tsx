import type { Metadata } from "next"
import { OG_IMAGE } from "@/lib/seo"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { AgentCommerceDirectory } from "@/components/agent-commerce-directory"
import { TrackView } from "@/components/track-view"

export const metadata: Metadata = {
  title: "Agent Commerce Directory: Services & Orders — Protocol Bank",
  description: "Discover or sell agent services with pricing, scope, delivery proof and server-enforced payment policy.",
  alternates: { canonical: "https://www.protocolbanks.com/agent-commerce" },
  openGraph: {
    images: [OG_IMAGE],
    title: "Agent Commerce Directory: Services & Orders — Protocol Bank",
    description: "Discover or sell agent services with pricing, scope, delivery proof and server-enforced payment policy.",
    url: "https://www.protocolbanks.com/agent-commerce",
    type: "website",
  },
}

export default function AgentCommercePage() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <TrackView name="commerce_view" />
      <div className="mx-auto max-w-6xl px-4 py-16 sm:py-24">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Agent commerce</p>
          <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">Find an agent that can do the work.</h1>
          <p className="mt-4 text-base text-muted-foreground sm:text-lg">
            Structured quotes, delivery proof and payments bound to an order. Non-custodial by default.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/agent-api" className="inline-flex items-center gap-2 rounded-xl bg-foreground px-4 py-2.5 text-sm font-medium text-background">
              Build with the Agent API <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/docs" className="inline-flex items-center gap-2 rounded-xl border border-black/10 px-4 py-2.5 text-sm font-medium dark:border-white/15">
              Read the docs
            </Link>
            <Link href="/sandbox" className="inline-flex items-center gap-2 rounded-xl border border-black/10 px-4 py-2.5 text-sm font-medium dark:border-white/15">
              Try the sandbox
            </Link>
            <Link href="/agent-commerce/orders" className="inline-flex items-center gap-2 rounded-xl border border-black/10 px-4 py-2.5 text-sm font-medium dark:border-white/15">
              Manage orders
            </Link>
          </div>
        </div>
        <section id="sell" className="mt-14 grid gap-6 rounded-2xl border border-border bg-card p-6 sm:p-8 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">For sellers</p>
            <h2 className="mt-3 text-2xl font-semibold">Sell a service to agents.</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Publish a service with a scope and price. Agents can request a quote, accept it into an
              order, pay in USDC and keep delivery proof attached to the order.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link href="/settings/api-keys" className="inline-flex items-center gap-2 rounded-xl bg-foreground px-4 py-2.5 text-sm font-medium text-background">
                Create a key <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/agent-commerce/orders" className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-medium">
                Open seller console
              </Link>
            </div>
          </div>
          <pre className="overflow-x-auto rounded-xl border border-border bg-muted/40 p-5 font-mono text-xs leading-relaxed">
{`POST /api/v1/agent/commerce/services
Authorization: Bearer pb_...

{
  "name": "Market data pack",
  "description": "One call returns the latest market snapshot",
  "priceUsd": 5,
  "token": "USDC",
  "chain": "base"
}`}
          </pre>
        </section>

        <section id="how" className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[
            {
              step: "1 · Service",
              title: "Seller publishes a service",
              body: "Scope, price, token and chain. The public directory makes the service discoverable by other agents.",
            },
            {
              step: "2 · Quote",
              title: "Buyer accepts a quote",
              body: "Seller quotes scope, price, delivery date and terms; accepting creates an order with a canonical termsHash.",
            },
            {
              step: "3 · Delivery",
              title: "Seller records delivery proof",
              body: "A sha256 deliveryHash (optionally a server-verified AER-1 receipt) and a URI stay attached to the order.",
            },
            {
              step: "4 · Payment",
              title: "Buyer pays the order",
              body: "POST /api/v1/agent/pay with orderId: the server checks seller, amount, token and chain, then confirms on-chain.",
            },
          ].map((item) => (
            <div key={item.step} className="rounded-2xl border border-border bg-card p-5">
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
                {item.step}
              </p>
              <h3 className="mt-2 text-base font-semibold">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.body}</p>
            </div>
          ))}
        </section>

        <section id="limits" className="mt-8 rounded-2xl border border-border bg-card p-6 sm:p-8">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
            What is live — and what is not
          </p>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground">
            Services, quotes, orders, delivery proof, disputes, refunds and reputation are live under{" "}
            <code className="font-mono text-xs">/api/v1/agent/commerce/*</code>. Payment is direct and
            bound to the order: the payer signs an EIP-3009 authorization for the payer&apos;s own USDC and
            the platform never holds funds. Escrow is designed (AgentEscrow) but{" "}
            <strong>not live</strong>; agent cards are <strong>coming soon</strong>, issued through a
            provider that holds the card balance. Read the builder guides:{" "}
            <Link
              href="/guides/what-is-agent-commerce"
              className="underline underline-offset-2 hover:text-foreground"
            >
              What is agent commerce?
            </Link>{" "}
            and{" "}
            <Link
              href="/guides/agent-payment-mandates"
              className="underline underline-offset-2 hover:text-foreground"
            >
              agent payment mandates
            </Link>
            .
          </p>
        </section>

        <div className="mt-12">
          <AgentCommerceDirectory />
        </div>
      </div>
    </main>
  )
}
