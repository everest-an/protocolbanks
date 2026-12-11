import type { Metadata } from "next"
import { OG_IMAGE } from "@/lib/seo"

export const metadata: Metadata = {
  title: "AI Trading Cockpit — a budget the agent cannot widen",
  description:
    "A Hyperliquid agent wallet that can trade but never withdraw. Set a budget, watch the strategy, pause or revoke anytime. Paper mode uses real market data with simulated money.",
  alternates: { canonical: "https://www.protocolbanks.com/trading" },
  openGraph: {
    images: [OG_IMAGE],
    title: "AI Trading Cockpit — a budget the agent cannot widen",
    description:
      "A Hyperliquid agent wallet that can trade but never withdraw. Paper mode uses real market data; live mode is trading-only.",
    url: "https://www.protocolbanks.com/trading",
    type: "website",
  },
}

export default function TradingLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
