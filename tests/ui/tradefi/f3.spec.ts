import { test, expect } from "@playwright/test"
import * as fs from "node:fs"
import * as path from "node:path"
import { assertNoCrash } from "../helpers"

const EVIDENCE_DIR = path.resolve(process.cwd(), "docs/tradefi/evidence/f3")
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

test("TradeFi F3 — Portfolio, Creator Studio, Statements & Claim Guards, and Payment Regression", async ({
  page,
}) => {
  const consoleErrors: string[] = []
  page.on("pageerror", (err) => consoleErrors.push(err.message))
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text())
  })

  // 1. 3-viewport layout & overflow check on /invest/portfolio, /invest/creator, /invest/statements
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height })

    await page.goto("/invest/portfolio")
    await page.waitForSelector('[data-testid="portfolio-summary-strip"]')
    await assertNoCrash(page)
    await assertNoHorizontalOverflow(page)
    await page.screenshot({
      path: path.join(EVIDENCE_DIR, `portfolio-${vp.name}.png`),
      fullPage: true,
    })

    await page.goto("/invest/creator")
    await page.waitForSelector('[data-testid="creator-strategy-list"]')
    await assertNoCrash(page)
    await assertNoHorizontalOverflow(page)
    await page.screenshot({
      path: path.join(EVIDENCE_DIR, `creator-${vp.name}.png`),
      fullPage: true,
    })

    await page.goto("/invest/statements")
    await page.waitForSelector('[data-testid="statements-list"]')
    await assertNoCrash(page)
    await assertNoHorizontalOverflow(page)
    await page.screenshot({
      path: path.join(EVIDENCE_DIR, `statements-${vp.name}.png`),
      fullPage: true,
    })
  }

  // 2. Portfolio tabs interaction
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/invest/portfolio")
  await page.waitForSelector('[data-testid="portfolio-positions-table"]')
  await page.getByTestId("portfolio-tab-fills").click()
  await expect(page.getByTestId("portfolio-fills-table")).toBeVisible()
  await page.getByTestId("portfolio-tab-orders").click()
  await expect(page.getByTestId("portfolio-orders-table")).toBeVisible()
  await page.getByTestId("portfolio-tab-ledger").click()
  await expect(page.getByTestId("portfolio-ledger-table")).toBeVisible()

  // 3. Creator Studio: unverified source 403 -> verified source draft
  await page.goto("/invest/creator")
  await page.waitForSelector('[data-testid="creator-new-strategy-form"]')

  await page.getByTestId("input-creator-name").fill("BTC 未验证测试策略")
  await page.getByTestId("input-creator-source").fill("unverified-src-01")
  await page.getByTestId("input-creator-thesis").fill("测试未核验信号源被拒绝场景。")
  await page.getByTestId("input-creator-loss").fill("单边下跌行情会产生回撤。")
  await page.getByTestId("btn-creator-submit").click()
  await expect(page.getByTestId("creator-create-error")).toBeVisible()

  await page.getByTestId("input-creator-name").fill("BTC 均线轮动测试策略")
  await page.getByTestId("input-creator-source").fill("src-alpha-verified-01")
  await page.getByTestId("input-creator-thesis").fill("BTC/USDT 现货趋势轮动规则，无杠杆。")
  await page.getByTestId("input-creator-loss").fill("宽幅震荡期存在连续小幅止损磨损。")
  await page.getByTestId("btn-creator-submit").click()
  await expect(page.getByTestId("creator-create-success")).toBeVisible()

  // 4. Statements: with-channel vs direct splits, Nile claim preview, strict guards, dispute freeze
  await page.goto("/invest/statements")
  await page.waitForSelector('[data-testid="statements-list"]')

  // With channel: 0.042000 -> author 0.012600, channel 0.006300, platform 0.023100
  await expect(page.getByTestId("statement-card-stmt-2026-11-author-ch")).toContainText("0.012600")
  await expect(page.getByTestId("statement-card-stmt-2026-11-author-ch")).toContainText("0.023100")
  await expect(page.getByTestId("statement-card-stmt-2026-11-channel")).toContainText("0.006300")

  // Direct: 0.042000 -> author 0.012600, platform 0.029400
  await expect(page.getByTestId("statement-card-stmt-2026-12-author-direct")).toContainText("0.012600")
  await expect(page.getByTestId("statement-card-stmt-2026-12-author-direct")).toContainText("0.029400")

  // Payable funded statement claim preview works on Nile testnet
  await page.getByTestId("claim-preview-btn-stmt-2026-11-author-ch").click()
  await expect(page.getByTestId("claim-preview-panel")).toBeVisible()
  await expect(page.getByTestId("claim-preview-panel")).toContainText("tron-nile")
  await expect(page.getByTestId("claim-preview-panel")).toContainText("12600")

  // Pending & disputed statements MUST block claim and show error banner (never claim preview)
  await page.getByTestId("claim-preview-btn-stmt-2026-10-pending").click()
  await expect(page.getByTestId("claim-error-banner")).toBeVisible()
  await expect(page.getByTestId("claim-preview-panel")).toHaveCount(0)

  await page.getByTestId("claim-preview-btn-stmt-2026-09-disputed").click()
  await expect(page.getByTestId("claim-error-banner")).toBeVisible()
  await expect(page.getByTestId("claim-preview-panel")).toHaveCount(0)

  // Wallet guards: wrong chain (tron-mainnet), unbound (409), address mismatch MUST block claim
  await page.getByTestId("mock-wallet-scenario-wrong_chain").click()
  await page.getByTestId("claim-preview-btn-stmt-2026-11-author-ch").click()
  await expect(page.getByTestId("claim-error-banner")).toContainText("Mainnet")
  await expect(page.getByTestId("claim-preview-panel")).toHaveCount(0)

  await page.getByTestId("mock-wallet-scenario-unbound").click()
  await page.getByTestId("claim-preview-btn-stmt-2026-11-author-ch").click()
  await expect(page.getByTestId("claim-error-banner")).toBeVisible()
  await expect(page.getByTestId("claim-preview-panel")).toHaveCount(0)

  await page.getByTestId("mock-wallet-scenario-address_mismatch").click()
  await page.getByTestId("claim-preview-btn-stmt-2026-11-author-ch").click()
  await expect(page.getByTestId("claim-error-banner")).toBeVisible()
  await expect(page.getByTestId("claim-preview-panel")).toHaveCount(0)

  // Restore connected Nile
  await page.getByTestId("mock-wallet-scenario-connected_nile").click()

  // Open dispute on review statement -> freezes statement (disputed) and blocks claim
  await page.getByTestId("dispute-open-btn-stmt-2026-12-author-direct").click()
  await page.getByTestId("dispute-input-stmt-2026-12-author-direct").fill("核对测试周期归属手续费明细")
  await page.getByTestId("dispute-submit-stmt-2026-12-author-direct").click()
  await expect(page.getByTestId("dispute-success-banner")).toBeVisible()
  await page.getByTestId("claim-preview-btn-stmt-2026-12-author-direct").click()
  await expect(page.getByTestId("claim-error-banner")).toBeVisible()
  await expect(page.getByTestId("claim-preview-panel")).toHaveCount(0)

  // 5. Existing payment & trading routes regression
  for (const route of ["/pay", "/balances", "/trading"]) {
    await page.goto(route)
    await assertNoCrash(page)
  }

  expect(consoleErrors, "No console or uncaught page errors").toEqual([])
})
