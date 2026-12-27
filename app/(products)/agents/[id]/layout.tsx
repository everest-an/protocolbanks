import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Agent Details — Protocol Bank",
  robots: { index: false, follow: false },
  alternates: { canonical: "https://www.protocolbanks.com/agents" },
}

export default function AgentDetailLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
