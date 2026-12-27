import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Security Model & Threat Model — Protocol Bank",
  description:
    "How Protocol Bank enforces mandates, protects agent keys and audits every decision. Non-custodial by design; report vulnerabilities privately.",
  alternates: { canonical: "https://www.protocolbanks.com/security" },
}

export default function SecurityLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
