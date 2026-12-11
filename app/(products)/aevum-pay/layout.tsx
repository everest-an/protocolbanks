import type { Metadata } from "next"
import { OG_IMAGE } from "@/lib/seo"

export const metadata: Metadata = {
  title: "Aevum Pay — testnet agent payment demo",
  description:
    "Connect a wallet, pay tUSD8 on Aevum Testnet, and verify the transfer from the Protocol Bank agent commerce demo. Testnet funds only; no real value moves.",
  alternates: { canonical: "https://www.protocolbanks.com/aevum-pay" },
  openGraph: {
    images: [OG_IMAGE],
    title: "Aevum Pay — testnet agent payment demo",
    description:
      "A testnet agent payment flow: connect a wallet, pay tUSD8 on Aevum, verify the transfer. Testnet funds only.",
    url: "https://www.protocolbanks.com/aevum-pay",
    type: "website",
  },
}

export default function AevumPayLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
