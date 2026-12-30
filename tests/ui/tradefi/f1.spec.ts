import { test, expect } from "@playwright/test"
import * as fs from "node:fs"
import * as path from "node:path"
import { assertNoCrash } from "../helpers"

const EVIDENCE_DIR = path.resolve(process.cwd(), "docs/tradefi/evidence/f1")
const VIEWPORTS = [
  { name: "mobile-390x844", width: 390, height: 844 },
  { name: "tablet-768x1024", width: 768, height: 1024 },
  { name: "desktop-1440x900", width: 1440, height: 900 },
] as const

test.beforeAll(() => {
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true })
})

async function assertNoHorizontalOverflow(page: import("@playwright/test").Page) {
  const overflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth - document.documentElement.clientWidth
  })
  expect(overflow, "Horizontal overflow must be <= 2px").toBeLessThanOrEqual(2)
}

test("TradeFi F1 — Home (/invest) & Discover (/invest/discover) across 390/768/1440 + interactive flows", async ({
  page,
}) => {
  const consoleErrors: string[] = []
  page.on("pageerror", (err) => consoleErrors.push(err.message))
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text())
  })

  // 1. Visual, layout, and overflow verification across all 3 required viewports
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height })

    // /invest Home
    await page.goto("/invest")
    await page.waitForSelector('[data-testid="paper-equity-value"]')
    await assertNoCrash(page)
    await assertNoHorizontalOverflow(page)

    await expect(page.getByTestId("tradefi-mode-banner")).toBeVisible()
    await expect(page.getByTestId("paper-equity-value")).toContainText("5,000.51")
    // TRON readonly wallet balance (2,500.00 tUSDT) strictly separated from paper equity
    await expect(page.getByTestId("tron-readonly-card")).toBeVisible()
    await expect(page.getByTestId("tron-wallet-connected")).toContainText("2,500.00")

    await page.screenshot({
      path: path.join(EVIDENCE_DIR, `invest-home-${vp.name}.png`),
      fullPage: true,
    })

    // /invest/discover Plaza
    await page.goto("/invest/discover")
    await page.waitForSelector('[data-testid="discover-strategy-list"]')
    await assertNoCrash(page)
    await assertNoHorizontalOverflow(page)

    // Default sort: drawdown ascending, missing placed last
    const cardIds = await page
      .locator('[data-testid^="strategy-card-"]')
      .evaluateAll((els) => els.map((el) => el.getAttribute("data-testid")))
    expect(cardIds[0]).toBe("strategy-card-strat-btc-alloc-v1") // 3.10%
    expect(cardIds[1]).toBe("strategy-card-strat-btc-trend-v1") // 4.20%
    expect(cardIds[cardIds.length - 1]).toBe("strategy-card-strat-btc-new-nodata") // null placed last

    // Missing metric displays "--", NEVER "0"
    await expect(page.getByTestId("strategy-dd-strat-btc-new-nodata")).toHaveText("--")
    await expect(page.getByTestId("strategy-ret-strat-btc-new-nodata")).toHaveText("--")

    // Watch-only address is separated and NOT labeled as copy-trading leader
    await expect(page.getByTestId("watch-only-addresses-section")).toContainText("仅观察 · 不可跟单")

    await page.screenshot({
      path: path.join(EVIDENCE_DIR, `invest-discover-${vp.name}.png`),
      fullPage: true,
    })
  }

  // 2. Interactive filters, empty state, sort, share link, and TRON unbound (409) state
  await page.setViewportSize({ width: 1440, height: 900 })

  // TRON unbound (409) never shows 0.00
  await page.goto("/invest")
  await page.waitForSelector('[data-testid="mock-wallet-scenario-unbound"]')
  await page.getByTestId("mock-wallet-scenario-unbound").click()
  await expect(page.getByTestId("tron-wallet-unbound")).toBeVisible()
  await expect(page.getByTestId("tron-wallet-unbound")).toContainText("余额：--")
  // Restore default scenario
  await page.getByTestId("mock-wallet-scenario-connected_nile").click()
  await expect(page.getByTestId("tron-wallet-connected")).toBeVisible()

  // Discover dual view, search empty state, reset, and share button
  await page.goto("/invest/discover")
  await page.waitForSelector('[data-testid="discover-strategy-list"]')

  await page.getByTestId("discover-tab-leader").click()
  await expect(page.getByTestId("strategy-card-strat-btc-breakout-v2")).toBeVisible()
  await expect(page.getByTestId("strategy-card-strat-btc-trend-v1")).toHaveCount(0)

  await page.getByTestId("discover-tab-all").click()
  await page.getByTestId("discover-search-input").fill("non-existent-xyz-999")
  await expect(page.getByTestId("discover-empty-state")).toBeVisible()

  await page.getByTestId("discover-reset-btn").click()
  await expect(page.getByTestId("discover-strategy-list")).toBeVisible()

  await page.getByTestId("share-btn-strat-btc-trend-v1").click()
  await expect(page.getByTestId("share-btn-strat-btc-trend-v1")).toContainText("已复制")

  // 3. Regression check: existing payment & trading routes remain intact
  await page.goto("/pay")
  await assertNoCrash(page)
  await page.goto("/trading")
  await assertNoCrash(page)

  expect(consoleErrors, "No console or uncaught page errors").toEqual([])
})
