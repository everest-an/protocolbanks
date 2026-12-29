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
  Trophy,
  Terminal,
  Layers,
  Split,
  Repeat,
  Inbox,
} from "lucide-react"

export interface ProductItem {
  href: string
  title: string
  description: string
  icon: React.ElementType
  disabled?: boolean
}

export interface ProductSectionConfig {
  id: string
  title: string
  items: ProductItem[]
}

// 1. Trading
export const tradingItems: ProductItem[] = [
  {
    href: "/invest",
    title: "TradeFi Invest",
    description: "Simulated copy-trading, strategies & settlement",
    icon: Landmark,
  },
  {
    href: "/trading",
    title: "AI Trading",
    description: "AI automated trading cockpit",
    icon: Bot,
  },
  {
    href: "/strategies",
    title: "Strategy Lab",
    description: "Discover, screen, define and paper-deploy strategies",
    icon: FlaskConical,
  },
  {
    href: "/leaderboard",
    title: "Leaderboard",
    description: "Server-computed strategy performance and branded reports",
    icon: Trophy,
  },
]

// 2. Payments & Acquiring
export const paymentsItems: ProductItem[] = [
  {
    href: "/pay",
    title: "Payments",
    description: "Single, batch, split, auto-pay and collect",
    icon: Send,
  },
  {
    href: "/batch-payment",
    title: "Batch Payments",
    description: "Pay many wallets from a spreadsheet",
    icon: Layers,
  },
  {
    href: "/split-payments",
    title: "Split Payments",
    description: "Split a payment across multiple recipients",
    icon: Split,
  },
  {
    href: "/subscriptions",
    title: "Subscriptions",
    description: "Recurring auto-pay and billing",
    icon: Repeat,
  },
  {
    href: "/receive",
    title: "Receive",
    description: "Payment links and incoming payments",
    icon: Inbox,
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

// 3. AI & Agents
export const aiAgentsItems: ProductItem[] = [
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
    href: "/agent-api",
    title: "Agent API",
    description: "Commerce, payments, cards and trading under one mandate",
    icon: Code,
  },
  {
    href: "/mcp",
    title: "MCP Server",
    description: "Connect agents from Claude or Cursor",
    icon: Terminal,
  },
  {
    href: "/card",
    title: "Card",
    description: "White-label virtual cards for you and your agents",
    icon: CreditCard,
  },
]

// 4. Finance & Account
export const financeAccountItems: ProductItem[] = [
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

/** Single source of truth for the logged-in desktop sidebar and mobile drawer. */
export const productSections: ProductSectionConfig[] = [
  { id: "trading", title: "Trading", items: tradingItems },
  { id: "payments", title: "Payments & Acquiring", items: paymentsItems },
  { id: "ai", title: "AI & Agents", items: aiAgentsItems },
  { id: "account", title: "Finance & Account", items: financeAccountItems },
]
