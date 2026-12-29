"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  LayoutDashboard,
  Compass,
  Briefcase,
  Sparkles,
  ReceiptText,
  ShieldAlert,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { isTradefiMockEnabled } from "@/lib/tradefi/mock-adapter"

const INVEST_TABS = [
  { href: "/invest", label: "资产总览", exact: true, icon: LayoutDashboard },
  { href: "/invest/discover", label: "发现广场", exact: false, icon: Compass },
  { href: "/invest/portfolio", label: "持仓流水", exact: false, icon: Briefcase },
  { href: "/invest/creator", label: "作者工作台", exact: false, icon: Sparkles },
  { href: "/invest/statements", label: "分账账单", exact: false, icon: ReceiptText },
]

export function TradefiShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const mockEnabled = isTradefiMockEnabled()

  return (
    <div className="min-h-[calc(100dvh-4rem)] w-full min-w-0 bg-[#F7F6F3] dark:bg-background text-foreground">
      {/* Persistent Paper / Testnet Mode Disclosure Bar */}
      <div
        data-testid="tradefi-mode-banner"
        className="border-b border-[#E4E2DD] dark:border-border bg-amber-50/90 dark:bg-amber-950/30"
      >
        <div className="mx-auto max-w-6xl px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#8A6116] dark:text-amber-400" />
            <span className="font-mono font-medium uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#8A6116]/15 text-[#8A6116] dark:text-amber-300 shrink-0">
              PAPER · TESTNET
            </span>
            <span className="text-[#4B4740] dark:text-amber-100/90 truncate sm:whitespace-normal">
              首期仅限 BTC/USDT 现货模拟跟随与 TRON Nile 测试分账，无真实入金、不触发主网交易签名。
            </span>
          </div>
          {mockEnabled && (
            <span
              data-testid="tradefi-mock-badge"
              className="font-mono text-[11px] px-2 py-0.5 rounded border border-[#E4E2DD] dark:border-border bg-white/80 dark:bg-card text-muted-foreground shrink-0"
            >
              [ dev-mock-adapter ]
            </span>
          )}
        </div>
      </div>

      {/* TradeFi Sub-Navigation */}
      <div className="sticky top-14 sm:top-16 z-30 border-b border-[#E4E2DD] dark:border-border bg-white/95 dark:bg-card/95 backdrop-blur-sm">
        <div className="mx-auto max-w-6xl px-3 sm:px-4">
          <nav
            aria-label="TradeFi navigation"
            className="flex items-center gap-1 overflow-x-auto no-scrollbar py-1.5"
          >
            {INVEST_TABS.map((tab) => {
              const Icon = tab.icon
              const active = tab.exact
                ? pathname === tab.href
                : pathname === tab.href || pathname.startsWith(`${tab.href}/`)
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={cn(
                    "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-2 text-sm transition-colors shrink-0 min-h-[40px]",
                    active
                      ? "bg-neutral-900 text-neutral-50 dark:bg-primary dark:text-primary-foreground font-medium"
                      : "text-[#6F6B64] dark:text-muted-foreground hover:text-foreground hover:bg-neutral-100 dark:hover:bg-secondary/60",
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{tab.label}</span>
                </Link>
              )
            })}
          </nav>
        </div>
      </div>

      {/* Main Content Frame */}
      <div className="mx-auto max-w-6xl px-4 py-6 sm:py-8 pb-24 md:pb-12">
        {children}
      </div>
    </div>
  )
}
