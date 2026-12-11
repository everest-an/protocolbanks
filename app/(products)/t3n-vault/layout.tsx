import type { Metadata } from "next"
import { OG_IMAGE } from "@/lib/seo"

export const metadata: Metadata = {
  title: "T3N Private Vendor Vault — private checks for agent payments",
  description:
    "A vendor stores a record in a T3N vault and grants the agent only a check. The agent verifies a vendor without reading the underlying data. Demo and trust boundary.",
  alternates: { canonical: "https://www.protocolbanks.com/t3n-vault" },
  openGraph: {
    images: [OG_IMAGE],
    title: "T3N Private Vendor Vault — private checks for agent payments",
    description:
      "A vendor stores a record in a T3N vault and grants the agent only a check. Verify without exposing the data.",
    url: "https://www.protocolbanks.com/t3n-vault",
    type: "website",
  },
}

export default function T3nVaultLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
