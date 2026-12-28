import fs from "node:fs"
import path from "node:path"
import sitemap from "@/app/sitemap"
import { GUIDES } from "@/lib/guides"

const ROOT = process.cwd()
const BASE = "https://www.protocolbanks.com"

const GUIDE_SLUGS = [
  "ai-crypto-trading",
  "ai-trading-strategies",
  "best-ai-trading-bots",
  "crypto-paper-trading",
  "hyperliquid-trading-bot",
  "is-ai-trading-safe",
  "trading-only-permissions",
  "what-is-hyperliquid",
  "what-is-agent-commerce",
  "agent-payment-mandates",
  "x402-vs-eip-3009",
]

function read(relativePath: string): string {
  return fs.readFileSync(path.join(ROOT, relativePath), "utf8")
}

describe("sitemap invariants", () => {
  const entries = sitemap()
  const urls = entries.map((entry) => entry.url)

  test("lists the public surfaces once, including the guides, zh docs, agents page and pillar guides", () => {
    expect(new Set(urls).size).toBe(urls.length)
    expect(entries.length).toBeGreaterThanOrEqual(44)
    const required = [
      "",
      "/agent-api",
      "/agent-commerce",
      "/sandbox",
      "/pricing",
      "/builders",
      "/leaderboard",
      "/strategy",
      "/strategy/daily",
      "/guides",
      "/agents",
      "/docs",
      "/docs/quickstart",
      "/docs/concepts",
      "/docs/api",
      "/docs/security",
      "/zh/docs",
      "/zh/docs/quickstart",
      "/zh/docs/concepts",
      "/zh/docs/api",
      "/zh/docs/security",
      "/help",
      "/product-guide",
      "/mcp",
      "/whitepaper",
      ...GUIDE_SLUGS.map((slug) => `/guides/${slug}`),
    ]
    for (const pathName of required) {
      expect(urls).toContain(`${BASE}${pathName}`)
    }
    for (const url of urls) expect(url.startsWith(`${BASE}/`) || url === BASE).toBe(true)
  })

  test("keeps noindex surfaces out of the sitemap", () => {
    expect(urls).not.toContain(`${BASE}/fees`)
    expect(urls).not.toContain(`${BASE}/checkout`)
  })

  test("uses per-page content dates instead of one build timestamp", () => {
    const dates = entries.map((entry) => new Date(entry.lastModified as Date))
    for (const date of dates) expect(Number.isNaN(date.getTime())).toBe(false)
    const distinct = new Set(dates.map((date) => date.toISOString().slice(0, 10)))
    expect(distinct.size).toBeGreaterThan(3)
    for (const value of distinct) expect(value).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})

describe("guide pages", () => {
  test("every guide has a self-referencing canonical, title, description and a slug prop", () => {
    for (const slug of GUIDE_SLUGS) {
      const source = read(`app/guides/${slug}/page.tsx`)
      expect(source).toContain(`canonical: "${BASE}/guides/${slug}"`)
      expect(source).toMatch(/title:\s*(?:"|TITLE)/)
      expect(source).toMatch(/description:/)
      expect(source).toContain(`slug="${slug}"`)
    }
  })

  test("the guide registry and the hub stay in sync and all slugs exist on disk", () => {
    expect(GUIDES.map((guide) => guide.slug).sort()).toEqual([...GUIDE_SLUGS].sort())
    const hub = read("app/guides/page.tsx")
    expect(hub).toContain("GUIDES.map")
    expect(hub).toContain("formatGuideDate")
    expect(hub).toContain("canonical: `${BASE_URL}/guides`")
    for (const guide of GUIDES) {
      expect(fs.existsSync(path.join(ROOT, "app", "guides", guide.slug, "page.tsx"))).toBe(true)
    }
  })

  test("guide titles stay within 20-60 chars and descriptions within 160 chars", () => {
    for (const guide of GUIDES) {
      expect(guide.title.length).toBeGreaterThanOrEqual(20)
      expect(guide.title.length).toBeLessThanOrEqual(60)
      expect(guide.description.length).toBeLessThanOrEqual(160)
    }
  })

  test("the shared article shell links the hub and emits TechArticle + Breadcrumb + FAQ schema with dates", () => {
    const article = read("components/guides/guide-article.tsx")
    expect(article).toContain('href="/guides"')
    expect(article).toContain('"@type": "TechArticle"')
    expect(article).toContain("dateModified")
    expect(article).toContain('"@type": "BreadcrumbList"')
    expect(article).toContain('"@type": "FAQPage"')
    expect(article).toContain("formatGuideDate")
    expect(article).toContain("<time dateTime={updatedAt}>")
  })
})

describe("page-level schema", () => {
  test("docs shell emits BreadcrumbList and a HowTo for quickstart", () => {
    const shell = read("components/docs/docs-shell.tsx")
    expect(shell).toContain('"@type": "BreadcrumbList"')
    expect(shell).toContain('"@type": "HowTo"')
    expect(shell).toContain('"@type": "HowToStep"')
    expect(shell).toContain('page.id === "quickstart"')
  })

  test("pricing page emits Product + Offer + BreadcrumbList", () => {
    const pricing = read("app/pricing/page.tsx")
    expect(pricing).toContain('"@type": "Product"')
    expect(pricing).toContain('"@type": "Offer"')
    expect(pricing).toContain('"@type": "BreadcrumbList"')
    expect(pricing).toContain("application/ld+json")
  })
})

describe("openGraph completeness", () => {
  test("every page that sets its own openGraph also sets an image", () => {
    const files: string[] = []
    function walk(dir: string) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) {
          if (entry.name === "admin" || entry.name === "settings") continue
          walk(full)
        } else if (entry.name === "page.tsx" || entry.name === "layout.tsx") {
          files.push(full)
        }
      }
    }
    walk(path.join(ROOT, "app"))
    const offenders: string[] = []
    for (const file of files) {
      const source = fs.readFileSync(file, "utf8")
      if (!/openGraph\s*:/.test(source)) continue
      if (!/images\s*:\s*\[\s*OG_IMAGE|images\s*:\s*\[/.test(source)) {
        offenders.push(path.relative(ROOT, file))
      }
    }
    expect(offenders).toEqual([])
  })
})

describe("pages that cannot export metadata get their own layout metadata", () => {
  test.each([
    ["app/(products)/agents/layout.tsx", /canonical:\s*"https:\/\/www\.protocolbanks\.com\/agents"/],
    ["app/(products)/agents/[id]/layout.tsx", /index:\s*false/],
    ["app/fees/layout.tsx", /index:\s*false/],
    ["app/checkout/layout.tsx", /index:\s*false/],
  ])("%s defines metadata", (file, pattern) => {
    const source = read(file)
    expect(source).toMatch(/export const metadata/)
    expect(source).toMatch(pattern)
  })
})

describe("IndexNow workflow", () => {
  const workflow = read(".github/workflows/indexnow-weekly.yml")

  test("reads the www sitemap with redirects, submits every URL and fails on rejection", () => {
    expect(workflow).toContain("SITE_HOST: www.protocolbanks.com")
    expect(workflow).toMatch(/curl -fsSL "https:\/\/\$\{SITE_HOST\}\/sitemap\.xml"/)
    expect(workflow).not.toContain("head -n 20")
    expect(workflow).toContain("keyLocation")
    expect(workflow).toMatch(/200\|202/)
    expect(workflow).toContain("exit 1")
  })
})
