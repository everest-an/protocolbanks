import {
  Send,
  Users,
  RefreshCw,
  Bot,
  ArrowRightLeft,
  CreditCard,
  ShoppingBag,
  Wallet,
  Code,
  Settings,
  BarChart3,
  FileText,
  Landmark,
  FlaskConical,
  Banknote,
} from "lucide-react"

export interface ProductItem {
  href: string
  title: string
  description: string
  icon: React.ElementType
  disabled?: boolean
}

// Trading (hero product, pinned to top)
export const tradingItems: ProductItem[] = [
  {
    href: "/trading",
    title: "AI Trading",
    description: "AI automated trading cockpit",
    icon: Bot,
  },
  {
    href: "/strategies",
    title: "Strategy Lab",
    description: "Discover, screen and race strategies",
    icon: FlaskConical,
  },
]

// AI & Card (agents + card program)
export const aiCardItems: ProductItem[] = [
  {
    href: "/agent-commerce/orders",
    title: "Agent Commerce",
    description: "Services, quotes, orders and agent payments",
    icon: ShoppingBag,
  },
  {
    href: "/agents/fleet",
    title: "Agent Fleet",
    description: "Budgets, caps, status and spend across every agent",
    icon: Users,
  },
  {
    href: "/agents",
    title: "Payment Agents",
    description: "Agent budgets, wallets and cards",
    icon: Bot,
  },
  {
    href: "/agents/proposals",
    title: "Agent Proposals",
    description: "Review and approve AI payment requests",
    icon: FileText,
  },
  {
    href: "/card",
    title: "Card",
    description: "White-label virtual cards for you and your agents",
    icon: CreditCard,
  },
  {
    href: "/agent-api",
    title: "Agent API",
    description: "Commerce, payments, cards and trading under one mandate",
    icon: Code,
  },
]

// Business (enterprise payments, treasury, ramp and OTC)
export const businessItems: ProductItem[] = [
  {
    href: "/finance",
    title: "Finance",
    description: "Cash, cashflow, invoices and trading P&L",
    icon: Landmark,
  },
  {
    href: "/analytics",
    title: "Analytics",
    description: "Treasury and AI token spend analytics",
    icon: BarChart3,
  },
  {
    href: "/pay",
    title: "Payments",
    description: "Single, batch, split, auto-pay and collect",
    icon: Send,
  },
  {
    href: "/vendors",
    title: "Contacts",
    description: "Manage suppliers and partners",
    icon: ShoppingBag,
  },
  {
    href: "/history",
    title: "Transactions",
    description: "History, reconciliation, and analytics",
    icon: ArrowRightLeft,
  },
  {
    href: "/swap",
    title: "Swap / OTC",
    description: "Cross-chain swap and OTC execution",
    icon: RefreshCw,
  },
  {
    href: "/offramp",
    title: "On/Off Ramp",
    description: "Convert between crypto and fiat",
    icon: Banknote,
  },
  {
    href: "/embed",
    title: "SDK / Embed",
    description: "Integrate payments into your app",
    icon: Code,
  },
]

// Account (wallet-level settings)
export const accountItems: ProductItem[] = [
  {
    href: "/balances",
    title: "Wallet",
    description: "Balances, activity, and quick actions across chains",
    icon: Wallet,
  },
  {
    href: "/settings",
    title: "Settings",
    description: "API keys, webhooks, and preferences",
    icon: Settings,
  },
]
