import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Protocol Fees — Protocol Bank",
  description: "Fee dashboard for connected wallets.",
  robots: { index: false, follow: true },
  alternates: { canonical: "https://www.protocolbanks.com/fees" },
}

export default function FeesLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
