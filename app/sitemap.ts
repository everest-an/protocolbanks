import type { MetadataRoute } from "next"

const BASE_URL = "https://www.protocolbanks.com"

type ChangeFrequency = NonNullable<MetadataRoute.Sitemap[number]["changeFrequency"]>

interface SitemapRoute {
  path: string
  priority: number
  changeFrequency: ChangeFrequency
  /** Date the page copy last changed (YYYY-MM-DD). Bump it when the page content changes. */
  updatedAt: string
}

const ROUTES: SitemapRoute[] = [
  { path: "", priority: 1.0, changeFrequency: "weekly", updatedAt: "2026-12-11" },
  { path: "/agent-api", priority: 1.0, changeFrequency: "weekly", updatedAt: "2026-12-11" },
  { path: "/sandbox", priority: 0.9, changeFrequency: "daily", updatedAt: "2026-12-11" },
  { path: "/pricing", priority: 0.9, changeFrequency: "weekly", updatedAt: "2026-11-12" },
  { path: "/agent-commerce", priority: 0.8, changeFrequency: "daily", updatedAt: "2026-12-11" },
  { path: "/use-cases/agent-buys-data-and-apis", priority: 0.8, changeFrequency: "monthly", updatedAt: "2026-12-11" },
  { path: "/builders", priority: 0.8, changeFrequency: "weekly", updatedAt: "2026-12-23" },
  { path: "/leaderboard", priority: 0.8, changeFrequency: "daily", updatedAt: "2026-12-28" },
  { path: "/strategy", priority: 0.8, changeFrequency: "daily", updatedAt: "2026-12-28" },
  { path: "/strategy/daily", priority: 0.8, changeFrequency: "daily", updatedAt: "2026-12-28" },
  { path: "/guides", priority: 0.7, changeFrequency: "weekly", updatedAt: "2026-12-27" },
  { path: "/trading", priority: 0.6, changeFrequency: "daily", updatedAt: "2026-12-13" },
  { path: "/aevum-pay", priority: 0.8, changeFrequency: "daily", updatedAt: "2026-12-11" },
  { path: "/t3n-vault", priority: 0.8, changeFrequency: "daily", updatedAt: "2026-12-11" },
  { path: "/agents", priority: 0.6, changeFrequency: "monthly", updatedAt: "2026-12-27" },
  { path: "/docs", priority: 0.9, changeFrequency: "weekly", updatedAt: "2026-11-08" },
  { path: "/docs/quickstart", priority: 0.9, changeFrequency: "weekly", updatedAt: "2026-11-08" },
  { path: "/docs/concepts", priority: 0.8, changeFrequency: "weekly", updatedAt: "2026-11-08" },
  { path: "/docs/api", priority: 0.9, changeFrequency: "weekly", updatedAt: "2026-11-08" },
  { path: "/docs/security", priority: 0.7, changeFrequency: "monthly", updatedAt: "2026-11-08" },
  { path: "/zh/docs", priority: 0.8, changeFrequency: "weekly", updatedAt: "2026-11-08" },
  { path: "/zh/docs/quickstart", priority: 0.8, changeFrequency: "weekly", updatedAt: "2026-11-08" },
  { path: "/zh/docs/concepts", priority: 0.8, changeFrequency: "weekly", updatedAt: "2026-11-08" },
  { path: "/zh/docs/api", priority: 0.8, changeFrequency: "weekly", updatedAt: "2026-11-08" },
  { path: "/zh/docs/security", priority: 0.7, changeFrequency: "monthly", updatedAt: "2026-11-08" },
  { path: "/help", priority: 0.8, changeFrequency: "weekly", updatedAt: "2026-11-08" },
  { path: "/product-guide", priority: 0.6, changeFrequency: "monthly", updatedAt: "2026-12-27" },
  { path: "/guides/ai-crypto-trading", priority: 0.6, changeFrequency: "monthly", updatedAt: "2026-12-11" },
  { path: "/guides/is-ai-trading-safe", priority: 0.6, changeFrequency: "monthly", updatedAt: "2026-12-11" },
  { path: "/guides/hyperliquid-trading-bot", priority: 0.6, changeFrequency: "monthly", updatedAt: "2026-12-11" },
  { path: "/guides/crypto-paper-trading", priority: 0.6, changeFrequency: "monthly", updatedAt: "2026-12-11" },
  { path: "/guides/best-ai-trading-bots", priority: 0.6, changeFrequency: "monthly", updatedAt: "2026-12-11" },
  { path: "/guides/what-is-hyperliquid", priority: 0.6, changeFrequency: "monthly", updatedAt: "2026-12-11" },
  { path: "/guides/ai-trading-strategies", priority: 0.6, changeFrequency: "monthly", updatedAt: "2026-12-11" },
  { path: "/guides/trading-only-permissions", priority: 0.6, changeFrequency: "monthly", updatedAt: "2026-12-11" },
  { path: "/guides/what-is-agent-commerce", priority: 0.7, changeFrequency: "monthly", updatedAt: "2026-12-27" },
  { path: "/guides/agent-payment-mandates", priority: 0.7, changeFrequency: "monthly", updatedAt: "2026-12-27" },
  { path: "/guides/x402-vs-eip-3009", priority: 0.7, changeFrequency: "monthly", updatedAt: "2026-12-27" },
  { path: "/live-track-record", priority: 0.3, changeFrequency: "daily", updatedAt: "2026-11-08" },
  { path: "/mcp", priority: 0.7, changeFrequency: "monthly", updatedAt: "2026-12-11" },
  { path: "/whitepaper", priority: 0.6, changeFrequency: "monthly", updatedAt: "2026-12-06" },
  { path: "/media-kit", priority: 0.3, changeFrequency: "monthly", updatedAt: "2026-11-08" },
  { path: "/risk-disclosure", priority: 0.7, changeFrequency: "monthly", updatedAt: "2026-12-10" },
  { path: "/terms", priority: 0.5, changeFrequency: "monthly", updatedAt: "2026-12-10" },
  { path: "/privacy", priority: 0.5, changeFrequency: "monthly", updatedAt: "2026-12-10" },
  { path: "/security", priority: 0.5, changeFrequency: "monthly", updatedAt: "2026-12-10" },
  { path: "/contact", priority: 0.4, changeFrequency: "yearly", updatedAt: "2026-12-23" },
]

/**
 * Sitemap for the public product surface. `lastModified` is each page's real
 * content date (not the build timestamp), so crawlers see meaningful recrawl
 * hints. Routes that are noindex (`/fees`, `/checkout`) are deliberately absent.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return ROUTES.map((route) => ({
    url: `${BASE_URL}${route.path}`,
    lastModified: new Date(`${route.updatedAt}T00:00:00.000Z`),
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }))
}
