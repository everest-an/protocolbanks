import {
  formatAuthorName,
  formatCreatorStrategiesHeading,
  formatBps,
  formatDateOnly,
  formatDays,
  formatFeeBps,
  formatUsdt,
  formatExactDecimal,
  formatBtc,
  formatUtcTimestamp,
  isStaleTimestamp,
  pnlDirection,
  riskLabel,
  sourceLabel,
  computeEstimatedOrderFee,
} from "@/lib/tradefi/format"
import {
  isTradefiMockEnabled,
  mockTradefiAdapter,
  setMockWalletScenario,
  TradefiApiError,
} from "@/lib/tradefi/mock-adapter"
import { tradefiClient } from "@/lib/tradefi/client"

describe("TradeFi formatting & fee contract (API.md / SETTLEMENT.md)", () => {
  test("missing metrics always render as '--', never '0'", () => {
    expect(formatUsdt(null)).toBe("--")
    expect(formatUsdt(undefined)).toBe("--")
    expect(formatUsdt("")).toBe("--")
    expect(formatExactDecimal(null)).toBe("--")
    expect(formatBtc(null)).toBe("--")
    expect(formatBps(null)).toBe("--")
    expect(formatBps(null, { signed: true })).toBe("--")
    expect(pnlDirection(null)).toBe("missing")
  })

  test("I1a null-field hardening: risk/source/date/days/fee/author never crash or fake 0/low", () => {
    expect(riskLabel(null)).toEqual({ label: "风险暂无数据", tone: "missing" })
    expect(riskLabel(undefined)).toEqual({ label: "风险暂无数据", tone: "missing" })
    expect(riskLabel("unknown_risk")).toEqual({ label: "风险暂无数据", tone: "missing" })
    expect(riskLabel("low")).toEqual({ label: "低风险 · Low", tone: "ok" })

    expect(sourceLabel(null)).toBe("来源暂无数据")
    expect(sourceLabel(undefined)).toBe("来源暂无数据")
    expect(sourceLabel("unknown")).toBe("来源暂无数据")

    expect(formatDateOnly(null)).toBe("暂无数据")
    expect(formatDateOnly(undefined)).toBe("暂无数据")
    expect(formatDateOnly("invalid-date")).toBe("暂无数据")
    expect(formatDateOnly("2026-12-29T00:00:00Z")).toBe("2026-12-29")

    expect(formatUtcTimestamp(null)).toBe("暂无数据")
    expect(isStaleTimestamp(null)).toBe(false)

    expect(formatDays(null)).toBe("暂无数据")
    expect(formatDays(undefined)).toBe("暂无数据")
    expect(formatDays(92)).toBe("92 天")

    expect(formatFeeBps(null)).toEqual({ pct: "暂无数据", bpsLabel: null })
    expect(formatFeeBps(undefined)).toEqual({ pct: "暂无数据", bpsLabel: null })
    expect(formatFeeBps(2)).toEqual({ pct: "0.02%", bpsLabel: "2 bps" })

    expect(formatAuthorName(null, null)).toBe("作者暂无数据")
    expect(formatAuthorName("", "")).toBe("作者暂无数据")
    expect(formatAuthorName(null, "ldr-1")).toBe("ldr-1")
    expect(formatAuthorName("Alpha Desk", "ldr-1")).toBe("Alpha Desk")

    expect(formatCreatorStrategiesHeading(null)).toBe("我的策略")
    expect(formatCreatorStrategiesHeading(undefined)).toBe("我的策略")
    expect(formatCreatorStrategiesHeading("")).toBe("我的策略")
    expect(formatCreatorStrategiesHeading("   ")).toBe("我的策略")
    expect(formatCreatorStrategiesHeading(null)).not.toContain("null")
    expect(formatCreatorStrategiesHeading("Alpha Desk Quant")).toBe("Alpha Desk Quant 的策略版本")
  })

  test("signed numbers carry explicit +/- sign and direction", () => {
    expect(formatUsdt("9.958000", { signed: true, decimals: 6, showUnit: false })).toBe("+9.958000")
    expect(formatUsdt("-10.038000", { signed: true, decimals: 6, showUnit: false })).toBe("-10.038000")
    expect(formatBps(100, { signed: true })).toBe("+1.00%")
    expect(formatBps(-100, { signed: true })).toBe("-1.00%")
    expect(pnlDirection("9.958000")).toBe("up")
    expect(pnlDirection("-10.038000")).toBe("down")
    expect(pnlDirection("0.000000")).toBe("flat")
  })

  test("computeEstimatedOrderFee floors to 6 decimals at 2 bps", () => {
    expect(computeEstimatedOrderFee("100.000000", 2)).toBe("0.020000")
    expect(computeEstimatedOrderFee("110.000000", 2)).toBe("0.022000")
    expect(computeEstimatedOrderFee("90.000000", 2)).toBe("0.018000")
    expect(computeEstimatedOrderFee("40.000000", 2)).toBe("0.008000")
    expect(computeEstimatedOrderFee("33.333333", 2)).toBe("0.006666")
  })
})

describe("TradeFi production isolation, same-origin CSRF write & error-gating regression", () => {
  const originalEnv = process.env
  const originalFetch = global.fetch

  beforeEach(() => {
    jest.resetModules()
    process.env = {
      ...originalEnv,
      NODE_ENV: "development",
      NEXT_PUBLIC_TRADEFI_MOCK_ADAPTER: "false",
    }
  })

  afterEach(() => {
    process.env = { ...originalEnv }
    global.fetch = originalFetch
  })

  function loadFreshTradefiClient(): typeof tradefiClient {
    // Isolate module-level cachedCSRFToken in client-security.ts across tests
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return (require("@/lib/tradefi/client") as { tradefiClient: typeof tradefiClient }).tradefiClient
  }

  test("mock adapter is strictly disabled when NODE_ENV === 'production'", () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: "production",
      NEXT_PUBLIC_TRADEFI_MOCK_ADAPTER: "true",
    }
    expect(isTradefiMockEnabled()).toBe(false)
  })

  test("mock adapter can be disabled in development via NEXT_PUBLIC_TRADEFI_MOCK_ADAPTER=false", () => {
    expect(isTradefiMockEnabled()).toBe(false)
  })

  test("valid same-origin write reuses /api/csrf, attaches x-csrf-token + Idempotency-Key + credentials", async () => {
    const fetchMock = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url === "/api/csrf") {
        return {
          ok: true,
          status: 200,
          json: async () => ({ csrfToken: "csrf-test-token-001" }),
        }
      }
      if (url === "/api/tradefi/v1/strategies") {
        const headers = new Headers(init?.headers)
        expect(init?.method).toBe("POST")
        expect(init?.credentials).toBe("include")
        expect(headers.get("x-csrf-token")).toBe("csrf-test-token-001")
        expect(headers.get("Idempotency-Key")).toMatch(/^strategy_create_/)
        expect(headers.get("Content-Type")).toBe("application/json")
        return {
          ok: true,
          status: 201,
          json: async () => ({
            data: { id: "strat-new-1", revisionId: "rev-1", version: 1, status: "draft" },
            requestId: "req_create_ok",
            asOf: "2026-12-29T00:00:00Z",
            mode: "paper",
          }),
        }
      }
      throw new Error(`Unexpected URL: ${url}`)
    })
    global.fetch = fetchMock as unknown as typeof fetch

    const client = loadFreshTradefiClient()
    const res = await client.createStrategy({
      name: "BTC Guard v2",
      kind: "rules",
      thesis: "Spot momentum filter",
      lossScenario: "Choppy range drawdowns",
      signalSourceId: "src-alpha-verified-01",
    })

    expect(res.data).toEqual({ id: "strat-new-1", revisionId: "rev-1", version: 1, status: "draft" })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[0][0]).toBe("/api/csrf")
    expect(fetchMock.mock.calls[1][0]).toBe("/api/tradefi/v1/strategies")
  })

  test("GET requests do not fetch /api/csrf or send x-csrf-token", async () => {
    const fetchMock = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers)
      expect(String(input)).toBe("/api/tradefi/v1/strategies")
      expect(headers.get("x-csrf-token")).toBeNull()
      expect(headers.get("Idempotency-Key")).toBeNull()
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: { items: [], nextCursor: null },
          requestId: "req_list_ok",
          asOf: "2026-12-29T00:00:00Z",
          mode: "paper",
        }),
      }
    })
    global.fetch = fetchMock as unknown as typeof fetch

    const client = loadFreshTradefiClient()
    const res = await client.listStrategies()
    expect(res.data.items).toEqual([])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  test("missing credentials (HTTP 401) rejects with TradefiApiError and never reports success", async () => {
    const fetchMock = jest.fn(async (input: RequestInfo | URL) => {
      if (String(input) === "/api/csrf") {
        return {
          ok: true,
          status: 200,
          json: async () => ({ csrfToken: "csrf-test-token-401" }),
        }
      }
      return {
        ok: false,
        status: 401,
        statusText: "Unauthorized",
        json: async () => ({
          error: "Unauthorized",
          requestId: "req_401_unit",
        }),
      }
    })
    global.fetch = fetchMock as unknown as typeof fetch

    const client = loadFreshTradefiClient()
    await expect(
      client.createFollow({
        previewId: "prv_unauth",
        acceptedTermsVersion: "paper-v0.3-2026-12",
      }),
    ).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHORIZED",
      message: "Unauthorized",
      retryable: false,
    })
  })

  test("backend CSRF rejection (HTTP 403) preserves backend validation error and never reports success", async () => {
    const fetchMock = jest.fn(async (input: RequestInfo | URL) => {
      if (String(input) === "/api/csrf") {
        return {
          ok: true,
          status: 200,
          json: async () => ({ csrfToken: "csrf-stale-token" }),
        }
      }
      return {
        ok: false,
        status: 403,
        statusText: "Forbidden",
        json: async () => ({
          error: "CSRF token mismatch",
        }),
      }
    })
    global.fetch = fetchMock as unknown as typeof fetch

    const client = loadFreshTradefiClient()
    await expect(
      client.publishStrategy("strat-1", { expectedVersion: 1, revisionId: "rev-1" }),
    ).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
      message: "CSRF token mismatch",
      retryable: false,
    })
  })

  test("unavailable /api/csrf blocks write before sending and never reports success", async () => {
    const fetchMock = jest.fn(async (input: RequestInfo | URL) => {
      if (String(input) === "/api/csrf") {
        return {
          ok: false,
          status: 500,
          json: async () => ({}),
        }
      }
      throw new Error("Write endpoint should not be called when CSRF token is unavailable")
    })
    global.fetch = fetchMock as unknown as typeof fetch

    const client = loadFreshTradefiClient()
    await expect(
      client.createFollow({
        previewId: "prv_nocsrf",
        acceptedTermsVersion: "paper-v0.3-2026-12",
      }),
    ).rejects.toMatchObject({
      status: 403,
      code: "CSRF_TOKEN_UNAVAILABLE",
      retryable: true,
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  test("live createFollow surfaces HTTP 503 SIMULATION_UNAVAILABLE as TradefiApiError", async () => {
    const fetchMock = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input) === "/api/csrf") {
        return {
          ok: true,
          status: 200,
          json: async () => ({ csrfToken: "csrf-test-token-503" }),
        }
      }
      const headers = new Headers(init?.headers)
      expect(headers.get("x-csrf-token")).toBe("csrf-test-token-503")
      expect(headers.get("Idempotency-Key")).toMatch(/^follow_create_/)
      return {
        ok: false,
        status: 503,
        statusText: "Service Unavailable",
        json: async () => ({
          error: {
            code: "SIMULATION_UNAVAILABLE",
            message: "Paper execution engine temporarily unavailable",
            retryable: true,
          },
          requestId: "req_503_unit",
        }),
      }
    })
    global.fetch = fetchMock as unknown as typeof fetch

    const client = loadFreshTradefiClient()
    await expect(
      client.createFollow({
        previewId: "prv_1",
        acceptedTermsVersion: "paper-v0.3-2026-12",
      }),
    ).rejects.toMatchObject({
      status: 503,
      code: "SIMULATION_UNAVAILABLE",
      retryable: true,
    })
  })
})

describe("TradeFi mock adapter contract compliance (API.md & SETTLEMENT.md)", () => {
  test("discover defaults to drawdown ascending with missing metrics placed last", async () => {
    const res = await mockTradefiAdapter.listStrategies({})
    expect(res.data.items.length).toBeGreaterThanOrEqual(4)
    expect(res.data.items[0].id).toBe("strat-btc-alloc-v1")
    expect(res.data.items[1].id).toBe("strat-btc-trend-v1")
    const last = res.data.items[res.data.items.length - 1]
    expect(last.id).toBe("strat-btc-new-nodata")
    expect(last.maxDrawdownBps).toBeNull()
    expect(last.netReturnBps).toBeNull()
  })

  test("fixed replay win and loss samples match API.md exact 6-decimal math", async () => {
    const win = await mockTradefiAdapter.getFollow("flw-replay-win")
    expect(win.data.netPnl).toBe("9.958000")
    expect(win.data.fees).toBe("0.042000")

    const loss = await mockTradefiAdapter.getFollow("flw-replay-loss")
    expect(loss.data.netPnl).toBe("-10.038000")
    expect(loss.data.fees).toBe("0.038000")
  })

  test("partial fill and rejected order follow exact fee rules", async () => {
    const partial = await mockTradefiAdapter.getFollow("flw-stopping-residual")
    expect(partial.data.status).toBe("stopping")
    expect(partial.data.residualQty).toBe("0.00040000")

    const fills = await mockTradefiAdapter.listFills("flw-stopping-residual")
    expect(fills.data.items[0].serviceFee).toBe("0.008000")

    const orders = await mockTradefiAdapter.listOrders("flw-stopping-residual")
    const rejectedOrder = orders.data.items.find((o) => o.status === "rejected")
    expect(rejectedOrder?.filledQty).toBe("0.00000000")
  })

  test("SETTLEMENT.md with-channel (3000/1500/5500) and direct (3000/0/7000) splits are exact", async () => {
    const res = await mockTradefiAdapter.listStatements()
    const withChAuthor = res.data.items.find((s) => s.id === "stmt-2026-11-author-ch")
    const withChChannel = res.data.items.find((s) => s.id === "stmt-2026-11-channel")
    const directAuthor = res.data.items.find((s) => s.id === "stmt-2026-12-author-direct")

    expect(withChAuthor?.gross).toBe("0.042000")
    expect(withChAuthor?.payable).toBe("0.012600")
    expect(withChAuthor?.platformRetained).toBe("0.023100")
    expect(withChChannel?.payable).toBe("0.006300")

    expect(directAuthor?.gross).toBe("0.042000")
    expect(directAuthor?.payable).toBe("0.012600")
    expect(directAuthor?.platformRetained).toBe("0.029400")
  })

  test("claim preview enforces strict SETTLEMENT.md guards", async () => {
    setMockWalletScenario("connected_nile")
    const ok = await mockTradefiAdapter.claimPreview("stmt-2026-11-author-ch", { expectedVersion: 2 })
    expect(ok.data.network).toBe("tron-nile")
    expect(ok.data.amountUnits).toBe("12600")

    await expect(
      mockTradefiAdapter.claimPreview("stmt-2026-10-pending", { expectedVersion: 1 }),
    ).rejects.toMatchObject({ code: "STATEMENT_NOT_CLAIMABLE" })

    await expect(
      mockTradefiAdapter.claimPreview("stmt-2026-09-disputed", { expectedVersion: 3 }),
    ).rejects.toMatchObject({ code: "STATEMENT_DISPUTED" })

    setMockWalletScenario("wrong_chain")
    await expect(
      mockTradefiAdapter.claimPreview("stmt-2026-11-author-ch", { expectedVersion: 2 }),
    ).rejects.toMatchObject({ code: "WRONG_NETWORK" })

    setMockWalletScenario("unbound")
    await expect(
      mockTradefiAdapter.claimPreview("stmt-2026-11-author-ch", { expectedVersion: 2 }),
    ).rejects.toMatchObject({ code: "WALLET_UNBOUND" })

    setMockWalletScenario("address_mismatch")
    await expect(
      mockTradefiAdapter.claimPreview("stmt-2026-11-author-ch", { expectedVersion: 2 }),
    ).rejects.toMatchObject({ code: "ADDRESS_MISMATCH" })

    setMockWalletScenario("connected_nile")
  })

  test("TradefiApiError preserves status and code", () => {
    const err = new TradefiApiError(503, {
      error: { code: "SIMULATION_UNAVAILABLE", message: "down", retryable: true },
      requestId: "req_1",
    })
    expect(err.status).toBe(503)
    expect(err.code).toBe("SIMULATION_UNAVAILABLE")
    expect(err.retryable).toBe(true)
  })
})
