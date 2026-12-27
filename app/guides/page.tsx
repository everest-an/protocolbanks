import type { Metadata } from "next"
import Link from "next/link"
import { OG_IMAGE } from "@/lib/seo"
import { formatGuideDate, GUIDES } from "@/lib/guides"

const BASE_URL = "https://www.protocolbanks.com"

export const metadata: Metadata = {
  title: "Guides: Agent Trading, Wallets & Agent Commerce",
  description:
    "Builder guides for agent commerce and agent trading: commerce orders, payment mandates, x402 vs EIP-3009, Hyperliquid, paper trading and trading-only permissions.",
  alternates: { canonical: `${BASE_URL}/guides` },
  openGraph: {
    images: [OG_IMAGE],
    title: "Guides: Agent Trading, Wallets & Agent Commerce",
    description:
      "Builder guides for agent commerce and agent trading: commerce orders, payment mandates, x402, Hyperliquid, paper trading and the Agent API policy layer.",
    url: `${BASE_URL}/guides`,
    type: "website",
  },
}

export default function GuidesIndexPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: BASE_URL },
          { "@type": "ListItem", position: 2, name: "Guides", item: `${BASE_URL}/guides` },
        ],
      },
      {
        "@type": "ItemList",
        name: "Protocol Bank guides",
        itemListElement: GUIDES.map((guide, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: guide.title,
          url: `${BASE_URL}/guides/${guide.slug}`,
        })),
      },
    ],
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16">
        <Link href="/" className="text-sm text-muted-foreground hover:text-foreground">
          ← Protocol Bank
        </Link>

        <p className="mt-6 font-mono text-[11px] tracking-[0.08em] text-muted-foreground">[ guides ]</p>
        <h1 className="mt-3 max-w-3xl text-3xl font-bold tracking-tight sm:text-4xl">
          Guides for building with the Agent API
        </h1>
        <p className="mt-4 max-w-[68ch] text-lg leading-relaxed text-muted-foreground">
          Practical guides on agent commerce, payment mandates and agent trading — and the policy layer
          that enforces the limits. The cockpit is a demo; the Agent API is the product.
        </p>

        <ul className="mt-10 space-y-4">
          {GUIDES.map((guide) => (
            <li key={guide.slug}>
              <Link
                href={`/guides/${guide.slug}`}
                className="block rounded-lg border border-[#E4E2DD] bg-white p-5 transition hover:border-foreground/30"
              >
                <p className="text-base font-semibold">{guide.title}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{guide.description}</p>
                <p className="mt-2 font-mono text-[11px] text-muted-foreground">
                  Updated <time dateTime={guide.updatedAt}>{formatGuideDate(guide.updatedAt)}</time> · /guides/{guide.slug}
                </p>
              </Link>
            </li>
          ))}
        </ul>

        <p className="mt-10 font-mono text-[11px] leading-relaxed text-muted-foreground">
          For agents:{" "}
          <a href="/llms.txt" className="text-primary underline underline-offset-2">
            /llms.txt
          </a>{" "}
          ·{" "}
          <a href="/.well-known/agent.json" className="text-primary underline underline-offset-2">
            /.well-known/agent.json
          </a>{" "}
          ·{" "}
          <a href="/api/agent.openapi.json" className="text-primary underline underline-offset-2">
            /api/agent.openapi.json
          </a>
        </p>
      </div>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
    </div>
  )
}
