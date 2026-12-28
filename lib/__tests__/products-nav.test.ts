import { productSections } from "@/lib/products-config"

const EXPECTED_SECTIONS = ["Trading", "Payments & Acquiring", "AI & Agents", "Finance & Account"]

const EXPECTED_HREFS = [
  "/trading",
  "/strategies",
  "/leaderboard",
  "/pay",
  "/batch-payment",
  "/split-payments",
  "/subscriptions",
  "/receive",
  "/vendors",
  "/history",
  "/swap",
  "/offramp",
  "/embed",
  "/agent-commerce/orders",
  "/agents/fleet",
  "/agents",
  "/agents/proposals",
  "/agent-api",
  "/mcp",
  "/card",
  "/finance",
  "/analytics",
  "/balances",
  "/settings",
]

describe("logged-in navigation", () => {
  it("groups the sidebar and mobile drawer into four ordered sections", () => {
    expect(productSections.map((section) => section.title)).toEqual(EXPECTED_SECTIONS)
  })

  it("includes every existing page once with no duplicate hrefs", () => {
    const hrefs = productSections.flatMap((section) => section.items.map((item) => item.href))
    expect(new Set(hrefs).size).toBe(hrefs.length)
    for (const href of EXPECTED_HREFS) {
      expect(hrefs).toContain(href)
    }
    for (const section of productSections) {
      for (const item of section.items) {
        expect(item.title.length).toBeGreaterThan(0)
        expect(item.description.length).toBeGreaterThan(0)
      }
    }
  })

  it("places pages in the intended section", () => {
    const sectionFor = (href: string) =>
      productSections.find((section) => section.items.some((item) => item.href === href))?.title
    expect(sectionFor("/trading")).toBe("Trading")
    expect(sectionFor("/strategies")).toBe("Trading")
    expect(sectionFor("/pay")).toBe("Payments & Acquiring")
    expect(sectionFor("/batch-payment")).toBe("Payments & Acquiring")
    expect(sectionFor("/subscriptions")).toBe("Payments & Acquiring")
    expect(sectionFor("/receive")).toBe("Payments & Acquiring")
    expect(sectionFor("/agent-commerce/orders")).toBe("AI & Agents")
    expect(sectionFor("/mcp")).toBe("AI & Agents")
    expect(sectionFor("/card")).toBe("AI & Agents")
    expect(sectionFor("/finance")).toBe("Finance & Account")
    expect(sectionFor("/balances")).toBe("Finance & Account")
    expect(sectionFor("/settings")).toBe("Finance & Account")
  })
})
