import { test, expect } from "@playwright/test"
import * as fs from "node:fs"
import * as path from "node:path"
import { assertNoCrash } from "../helpers"

const EVIDENCE_DIR = path.resolve(process.cwd(), "docs/tradefi/evidence/f2")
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

test("TradeFi F2 — Strategy Detail, Follow Preview/Confirm, Replay Samples, and Stopping Persistence", async ({
  page,
}) => {
  const consoleErrors: string[] = []
  page.on("pageerror", (err) => consoleErrors.push(err.message))
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text())
  })

  // 1. 3-viewport layout & overflow check on Strategy Detail (share link) & Follow Detail (stopping residual)
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height })

    await page.goto("/invest/strategies/strat-btc-trend-v1?ref=partner_a")
    await page.waitForSelector('[data-testid="strategy-detail-title"]')
    await assertNoCrash(page)
    await assertNoHorizontalOverflow(page)
    await expect(page.getByTestId("share-attribution-pill")).toContainText("partner_a")
    await expect(page.getByTestId("strategy-curve-chart")).toBeVisible()

    await page.screenshot({
      path: path.join(EVIDENCE_DIR, `strategy-detail-${vp.name}.png`),
      fullPage: true,
    })

    await page.goto("/invest/follows/flw-stopping-residual")
    await page.waitForSelector('[data-testid="follow-status-badge"]')
    await assertNoCrash(page)
    await assertNoHorizontalOverflow(page)
    await expect(page.getByTestId("stopping-residual-banner")).toBeVisible()
    await expect(page.getByTestId("residual-qty-value")).toContainText("0.00040000")

    await page.screenshot({
      path: path.join(EVIDENCE_DIR, `follow-stopping-${vp.name}.png`),
      fullPage: true,
    })
  }

  // 2. Refresh persistence for stopping status (must NOT render as closed)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/invest/follows/flw-stopping-residual")
  await page.waitForSelector('[data-testid="stopping-residual-banner"]')
  await page.reload()
  await page.waitForSelector('[data-testid="stopping-residual-banner"]')
  await expect(page.getByTestId("follow-status-badge")).toContainText("停止中")
  await expect(page.getByTestId("residual-qty-value")).toContainText("0.00040000")

  // 3. Fixed API.md replay win & loss samples
  await page.goto("/invest/follows/flw-replay-win")
  await page.waitForSelector('[data-testid="follow-net-pnl"]')
  await expect(page.getByTestId("follow-net-pnl")).toContainText("+9.958000")
  await expect(page.getByTestId("follow-fees")).toContainText("0.042000")

  await page.goto("/invest/follows/flw-replay-loss")
  await page.waitForSelector('[data-testid="follow-net-pnl"]')
  await expect(page.getByTestId("follow-net-pnl")).toContainText("-10.038000")
  await expect(page.getByTestId("follow-fees")).toContainText("0.038000")

  // 4. Private strategy returns 404 UI
  await page.goto("/invest/strategies/strat-private-hidden")
  await page.waitForSelector('[data-testid="strategy-404"]')
  await expect(page.getByTestId("strategy-404")).toBeVisible()

  // 5. Strategy Detail interactive curve toggle + negative cases + happy path follow creation
  await page.goto("/invest/strategies/strat-btc-trend-v1?ref=partner_a")
  await page.waitForSelector('[data-testid="strategy-detail-title"]')

  await page.getByTestId("window-btn-7d").click()
  await page.getByTestId("window-btn-90d").click()
  await page.getByTestId("window-btn-30d").click()

  // Negative 1: over-budget 422
  await page.getByTestId("input-follow-budget").fill("99999")
  await page.getByTestId("btn-preview-follow").click()
  await expect(page.getByTestId("preview-error-alert")).toBeVisible()

  // Restore valid budget
  await page.getByTestId("input-follow-budget").fill("1000")

  // Negative 2: expired preview -> 409 PREVIEW_EXPIRED
  await page.getByTestId("mock-expired-preview-toggle").check()
  await page.getByTestId("btn-preview-follow").click()
  await expect(page.getByTestId("follow-preview-panel")).toBeVisible()
  await page.getByTestId("checkbox-accept-terms").check()
  await page.getByTestId("btn-confirm-follow").click()
  await expect(page.getByTestId("confirm-error-alert")).toBeVisible()
  await page.getByTestId("mock-expired-preview-toggle").uncheck()

  // Negative 3: decline does not create follow
  await page.getByTestId("btn-preview-follow").click()
  await expect(page.getByTestId("follow-preview-panel")).toBeVisible()
  await page.getByTestId("btn-decline-follow").click()
  await expect(page.getByTestId("follow-preview-panel")).toHaveCount(0)

  // Happy path: preview -> accept terms -> confirm -> follow detail -> pause -> resume -> stop
  await page.getByTestId("btn-preview-follow").click()
  await expect(page.getByTestId("follow-preview-panel")).toBeVisible()
  await page.getByTestId("checkbox-accept-terms").check()
  await page.getByTestId("btn-confirm-follow").click()

  await page.waitForURL(/\/invest\/follows\/flw[_-]/)
  await page.waitForSelector('[data-testid="follow-status-badge"]')
  await expect(page.getByTestId("follow-status-badge")).toContainText("运行中")

  await page.getByTestId("btn-follow-pause").click()
  await expect(page.getByTestId("follow-status-badge")).toContainText("已暂停")

  await page.getByTestId("btn-follow-resume").click()
  await expect(page.getByTestId("follow-status-badge")).toContainText("运行中")

  await page.getByTestId("btn-follow-stop-open").click()
  await expect(page.getByTestId("stop-exit-panel")).toBeVisible()
  await page.getByTestId("radio-exit-close").click()
  await page.getByTestId("btn-confirm-stop").click()
  await expect(page.getByTestId("follow-status-badge")).toContainText("已停止")

  expect(consoleErrors, "No console or uncaught page errors").toEqual([])
})
