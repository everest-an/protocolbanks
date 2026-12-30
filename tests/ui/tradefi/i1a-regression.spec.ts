import { test, expect } from "@playwright/test"
import * as fs from "node:fs"
import * as path from "node:path"
import { assertNoCrash } from "../helpers"

const EVIDENCE_DIR = path.resolve(process.cwd(), "docs/tradefi/evidence/i1a")
const VIEWPORTS = [
  { name: "mobile-390x844", width: 390, height: 844 },
  { name: "tablet-768x1024", width: 768, height: 1024 },
  { name: "desktop-1440x900", width: 1440, height: 900 },
] as const

const NULL_STRATEGY = {
  id: "strat-null-live",
  name: "BTC Live Null-Field Strategy",
  kind: "rules",
  leaderId: null,
  leaderName: null,
  leaderVerified: null,
  revisionId: "rev-null-1",
  version: null,
  status: "published",
  risk: null,
  riskSummary: null,
  source: null,
  startedAt: null,
  days: null,
  netReturnBps: null,
  maxDrawdownBps: null,
  updatedAt: null,
  reason: null,
  thesis: null,
  lossScenario: null,
  feeBps: null,
  curve: null,
  capacityRemaining: null,
}

test.beforeAll(() => {
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true })
})

async function assertNoHorizontalOverflow(page: import("@playwright/test").Page) {
  const overflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth - document.documentElement.clientWidth
  })
  expect(overflow, "Horizontal overflow must be <= 2px").toBeLessThanOrEqual(2)
}

test("TradeFi I1a Regression — Live API null fields (risk/source/return/date/fee/author/curve) & 503 SIMULATION_UNAVAILABLE", async ({
  page,
}) => {
  const consoleErrors: string[] = []
  page.on("pageerror", (err) => consoleErrors.push(err.message))
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text())
  })

  await page.route("**/api/csrf", async (route) => {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ csrfToken: "csrf-i1a-e2e-token" }),
    })
  })

  // Intercept live /api/tradefi/v1/* responses (requires NEXT_PUBLIC_TRADEFI_MOCK_ADAPTER=false)
  await page.route("**/api/tradefi/v1/**", async (route) => {
    const url = new URL(route.request().url())
    const pathname = url.pathname
    const method = route.request().method()
    const nowIso = new Date().toISOString()

    if (pathname.startsWith("/api/tradefi/v1/leaders/") && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: {
            id: "ldr-alpha-desk",
            displayName: null,
            verified: false,
            strategies: [],
          },
          requestId: "req_i1a_leader_null",
          asOf: nowIso,
          mode: "paper",
        }),
      })
    }

    if (pathname === "/api/tradefi/v1/strategies" && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: { items: [NULL_STRATEGY], nextCursor: null },
          requestId: "req_i1a_list",
          asOf: nowIso,
          mode: "paper",
        }),
      })
    }

    if (pathname === "/api/tradefi/v1/strategies/strat-null-live" && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: NULL_STRATEGY,
          requestId: "req_i1a_detail",
          asOf: nowIso,
          mode: "paper",
        }),
      })
    }

    if (pathname === "/api/tradefi/v1/portfolio" && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: {
            currency: "USDT",
            cash: "5000.000000",
            reservedCash: "0.000000",
            availableCash: "5000.000000",
            equity: "5000.000000",
            netPnl: "0.000000",
            dayPnl: "0.000000",
            positions: [],
            fees: "0.000000",
          },
          requestId: "req_i1a_portfolio",
          asOf: nowIso,
          mode: "paper",
        }),
      })
    }

    if (pathname === "/api/tradefi/v1/follows" && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: { items: [], nextCursor: null },
          requestId: "req_i1a_follows",
          asOf: nowIso,
          mode: "paper",
        }),
      })
    }

    if (pathname === "/api/tradefi/v1/wallet/tron" && method === "GET") {
      return route.fulfill({
        status: 409,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "WALLET_UNBOUND", message: "未绑定钱包", retryable: false },
          requestId: "req_i1a_tron",
        }),
      })
    }

    if (pathname === "/api/tradefi/v1/follows/preview" && method === "POST") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: {
            previewId: "prv_i1a_503",
            expiresAt: new Date(Date.now() + 300_000).toISOString(),
            config: {
              revisionId: "rev-null-1",
              budget: "1000.000000",
              symbol: "BTC/USDT",
              maxOrder: "200.000000",
              maxPosition: "1000.000000",
              maxSlippageBps: 30,
              lossLimitBps: 1000,
              entry: "next_signal",
            },
            termsVersion: "paper-v0.3-2026-12",
            feeBps: 2,
            estimatedMaxOrderFee: "0.040000",
          },
          requestId: "req_i1a_preview",
          asOf: nowIso,
          mode: "paper",
        }),
      })
    }

    if (pathname === "/api/tradefi/v1/follows" && method === "POST") {
      const reqHeaders = route.request().headers()
      expect(reqHeaders["x-csrf-token"]).toBe("csrf-i1a-e2e-token")
      expect(reqHeaders["idempotency-key"]).toBeTruthy()
      return route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          error: {
            code: "SIMULATION_UNAVAILABLE",
            message: "Paper execution engine temporarily unavailable",
            retryable: true,
          },
          requestId: "req_i1a_503",
        }),
      })
    }

    return route.continue()
  })

  // 1. /invest Home + /invest/discover + /invest/strategies/strat-null-live across all 3 viewports
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height })

    // Home with null strategy
    await page.goto("/invest")
    await page.waitForSelector('[data-testid="paper-equity-value"]')
    await assertNoCrash(page)
    await assertNoHorizontalOverflow(page)
    await expect(page.locator("body")).toContainText("风险暂无数据")
    await expect(page.locator("body")).toContainText("来源暂无数据")
    await expect(page.locator("body")).not.toContainText("低风险 · Low")

    // Discover with null strategy
    await page.goto("/invest/discover")
    await page.waitForSelector('[data-testid="strategy-card-strat-null-live"]')
    await assertNoCrash(page)
    await assertNoHorizontalOverflow(page)

    await expect(page.getByTestId("strategy-risk-strat-null-live")).toHaveText("风险暂无数据")
    await expect(page.getByTestId("strategy-dd-strat-null-live")).toHaveText("--")
    await expect(page.getByTestId("strategy-ret-strat-null-live")).toHaveText("--")
    await expect(page.getByTestId("strategy-days-strat-null-live")).toHaveText("暂无数据")
    await expect(page.getByTestId("strategy-card-strat-null-live")).toContainText("来源暂无数据")
    await expect(page.getByTestId("strategy-card-strat-null-live")).toContainText("作者暂无数据")
    await expect(page.getByTestId("strategy-card-strat-null-live")).toContainText("起始 暂无数据")
    await expect(page.getByTestId("strategy-card-strat-null-live")).not.toContainText("低风险")
    await expect(page.getByTestId("strategy-card-strat-null-live")).not.toContainText("0 天")

    await page.screenshot({
      path: path.join(EVIDENCE_DIR, `i1a-discover-null-${vp.name}.png`),
      fullPage: true,
    })

    // Strategy Detail with all null fields
    await page.goto("/invest/strategies/strat-null-live")
    await page.waitForSelector('[data-testid="strategy-detail-title"]')
    await assertNoCrash(page)
    await assertNoHorizontalOverflow(page)

    await expect(page.getByTestId("strategy-detail-risk")).toHaveText("风险暂无数据")
    await expect(page.getByTestId("strategy-detail-source")).toHaveText("来源暂无数据")
    await expect(page.getByTestId("strategy-detail-author")).toHaveText("作者暂无数据")
    await expect(page.getByTestId("strategy-detail-started")).toContainText("暂无数据")
    await expect(page.getByTestId("strategy-detail-updated")).toContainText("暂无数据")
    await expect(page.getByTestId("strategy-detail-dd")).toHaveText("--")
    await expect(page.getByTestId("strategy-detail-ret")).toHaveText("--")
    await expect(page.getByTestId("strategy-detail-fee")).toHaveText("暂无数据")
    await expect(page.getByTestId("strategy-curve-empty")).toBeVisible()

    await page.screenshot({
      path: path.join(EVIDENCE_DIR, `i1a-detail-null-${vp.name}.png`),
      fullPage: true,
    })
  }

  // 1b. Creator page with null displayName MUST NOT render "null 的策略版本"
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/invest/creator")
  await page.waitForSelector('[data-testid="creator-strategies-heading"]')
  await assertNoCrash(page)
  await expect(page.getByTestId("creator-strategies-heading")).toContainText("我的策略")
  await expect(page.locator("body")).not.toContainText("null 的策略版本")

  // 2. Follow confirm receives 503 SIMULATION_UNAVAILABLE -> MUST NOT show success or navigate
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/invest/strategies/strat-null-live")
  await page.waitForSelector('[data-testid="btn-preview-follow"]')
  await page.getByTestId("btn-preview-follow").click()
  await expect(page.getByTestId("follow-preview-panel")).toBeVisible()
  await page.getByTestId("checkbox-accept-terms").check()
  await page.getByTestId("btn-confirm-follow").click()

  await expect(page.getByTestId("confirm-error-alert")).toBeVisible()
  await expect(page.getByTestId("confirm-error-alert")).toContainText("503")
  await expect(page.getByTestId("confirm-error-alert")).toContainText("SIMULATION_UNAVAILABLE")
  await expect(page.getByTestId("confirm-error-alert")).toContainText("未生效")
  expect(page.url()).toContain("/invest/strategies/strat-null-live")
  await expect(page.locator("body")).not.toContainText("模拟跟随已创建")

  await page.screenshot({
    path: path.join(EVIDENCE_DIR, "i1a-confirm-503-desktop-1440x900.png"),
    fullPage: true,
  })

  // Filter out intentional 409/503 network resource log messages from browser console
  const unexpectedErrors = consoleErrors.filter(
    (msg) => !msg.includes("409") && !msg.includes("503") && !msg.includes("Failed to load resource"),
  )
  expect(unexpectedErrors, "Zero uncaught JS or React errors").toEqual([])
})
