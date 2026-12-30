import type { Metadata } from "next"
import { TradefiShell } from "@/components/tradefi/tradefi-shell"

export const metadata: Metadata = {
  title: "TradeFi — 模拟策略投资与带单广场 | Protocol Bank",
  description:
    "BTC/USDT 现货模拟策略跟随、透明净值与费用核算、以及 TRON Nile 测试网合作方分账对账。",
}

export default function InvestLayout({ children }: { children: React.ReactNode }) {
  return <TradefiShell>{children}</TradefiShell>
}
