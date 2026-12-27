import type { Metadata } from "next"
import { OG_IMAGE } from "@/lib/seo"

export const metadata: Metadata = {
  title: "Agent Accounts, Budgets & Cards — Protocol Bank",
  description:
    "Create an agent account with its own wallet, budget and policy. One card per agent, issued via a provider and scoped to the agent budget; cards coming soon.",
  alternates: { canonical: "https://www.protocolbanks.com/agents" },
  openGraph: {
    images: [OG_IMAGE],
    title: "Agent Accounts, Budgets & Cards — Protocol Bank",
    description:
      "Per-agent wallet, budget, policy and a card scoped to the agent budget. Cards are coming soon; the issuer holds the balance.",
    url: "https://www.protocolbanks.com/agents",
    type: "website",
  },
}

export default function AgentsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
