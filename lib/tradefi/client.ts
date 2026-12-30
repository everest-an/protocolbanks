/**
 * Unified TradeFi v1 API client.
 *
 * - Routes to `/api/tradefi/v1/*` in production or whenever `NEXT_PUBLIC_TRADEFI_MOCK_ADAPTER=false`.
 * - Routes to the isolated dev-only `mockTradefiAdapter` ONLY in non-production when enabled.
 * - Attaches `Idempotency-Key` on all POST requests per docs/tradefi/API.md.
 */

import type {
  ApiEnvelope,
  ApiErrorPayload,
  ApiListData,
  ClaimPreview,
  FollowActionRequest,
  FollowConfig,
  FollowDetail,
  FollowPreview,
  Leader,
  LedgerEntry,
  Portfolio,
  Statement,
  Strategy,
  StrategyDetail,
  StrategyKind,
  StrategyRisk,
  StrategySort,
  StrategyWindow,
  TradeFill,
  TradeOrder,
  TronWalletReadonly,
} from "./types"
import { isTradefiMockEnabled, mockTradefiAdapter, TradefiApiError } from "./mock-adapter"
import { getCSRFToken } from "@/lib/security/client-security"

const API_BASE = "/api/tradefi/v1"
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"])

function generateIdempotencyKey(scope: string): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `${scope}_${crypto.randomUUID()}`
  }
  return `${scope}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
}

function isSameOriginUrl(url: string): boolean {
  if (url.startsWith("/") && !url.startsWith("//")) {
    return true
  }
  if (typeof window !== "undefined" && window.location?.origin) {
    try {
      return new URL(url, window.location.origin).origin === window.location.origin
    } catch {
      return false
    }
  }
  return false
}

function resolveDefaultErrorCode(status: number): string {
  if (status === 401) return "UNAUTHORIZED"
  if (status === 403) return "FORBIDDEN"
  if (status === 503) return "SIMULATION_UNAVAILABLE"
  return `HTTP_${status}`
}

function resolveDefaultErrorMessage(status: number, statusText?: string): string {
  if (status === 401) return "请先登录后再继续操作。"
  if (status === 403) return "当前请求未通过安全或权限校验。"
  if (status === 503) return "模拟执行服务暂不可用，请稍后重试。"
  return statusText || "请求失败，请稍后重试。"
}

async function liveFetch<T>(
  path: string,
  init?: RequestInit & { idempotencyScope?: string },
): Promise<{ envelope: ApiEnvelope<T>; status: number }> {
  const targetUrl = `${API_BASE}${path}`
  const method = (init?.method || "GET").toUpperCase()
  const isMutating = MUTATING_METHODS.has(method)

  const headers = new Headers(init?.headers)
  headers.set("Accept", "application/json")

  if (isMutating) {
    if (!headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json")
    }
    if (!headers.has("Idempotency-Key")) {
      headers.set("Idempotency-Key", generateIdempotencyKey(init?.idempotencyScope || "tradefi"))
    }
    if (isSameOriginUrl(targetUrl) && !headers.has("x-csrf-token")) {
      let csrfToken: string | null = null
      try {
        csrfToken = await getCSRFToken()
      } catch {
        csrfToken = null
      }
      if (typeof csrfToken !== "string" || !csrfToken.trim()) {
        throw new TradefiApiError(403, {
          error: {
            code: "CSRF_TOKEN_UNAVAILABLE",
            message: "无法获取安全校验凭据（CSRF Token），请刷新页面或重新登录后重试。",
            retryable: true,
          },
          requestId: "csrf_init",
        })
      }
      headers.set("x-csrf-token", csrfToken.trim())
    }
  }

  const res = await fetch(targetUrl, {
    ...init,
    method,
    headers,
    credentials: "include",
    cache: "no-store",
  })

  const body = await res.json().catch(() => null)
  if (!res.ok) {
    const rawError = body && typeof body === "object" ? (body as Record<string, unknown>).error : null
    const errObj =
      rawError && typeof rawError === "object"
        ? (rawError as Record<string, unknown>)
        : body && typeof body === "object"
          ? (body as Record<string, unknown>)
          : null

    const code =
      errObj && typeof errObj.code === "string" && errObj.code.trim()
        ? errObj.code.trim()
        : resolveDefaultErrorCode(res.status)

    const message =
      errObj && typeof errObj.message === "string" && errObj.message.trim()
        ? errObj.message.trim()
        : typeof rawError === "string" && rawError.trim()
          ? rawError.trim()
          : resolveDefaultErrorMessage(res.status, res.statusText)

    const retryable =
      errObj && typeof errObj.retryable === "boolean"
        ? errObj.retryable
        : res.status >= 500 || res.status === 429

    const requestId =
      body && typeof body === "object" && typeof (body as Record<string, unknown>).requestId === "string"
        ? ((body as Record<string, unknown>).requestId as string)
        : "unknown"

    const errPayload: ApiErrorPayload = {
      error: { code, message, retryable },
      requestId,
    }
    throw new TradefiApiError(res.status, errPayload)
  }

  if (!body || typeof body !== "object" || !("data" in (body as Record<string, unknown>))) {
    throw new TradefiApiError(res.status, {
      error: {
        code: "INVALID_RESPONSE",
        message: "服务端返回数据异常，请稍后重试。",
        retryable: true,
      },
      requestId: "unknown",
    })
  }

  return { envelope: body as ApiEnvelope<T>, status: res.status }
}

export const tradefiClient = {
  isMockMode(): boolean {
    return isTradefiMockEnabled()
  },

  async listStrategies(params?: {
    kind?: StrategyKind | "all"
    risk?: StrategyRisk | "all"
    minDays?: number
    maxDrawdownBps?: number
    q?: string
    window?: StrategyWindow
    sort?: StrategySort
  }): Promise<ApiEnvelope<ApiListData<Strategy>>> {
    if (isTradefiMockEnabled()) {
      return mockTradefiAdapter.listStrategies(params)
    }
    const sp = new URLSearchParams()
    if (params?.kind && params.kind !== "all") sp.set("kind", params.kind)
    if (params?.risk && params.risk !== "all") sp.set("risk", params.risk)
    if (params?.minDays) sp.set("minDays", String(params.minDays))
    if (params?.maxDrawdownBps) sp.set("maxDrawdownBps", String(params.maxDrawdownBps))
    if (params?.q) sp.set("q", params.q)
    if (params?.window) sp.set("window", params.window)
    if (params?.sort) sp.set("sort", params.sort)
    const qs = sp.toString()
    const { envelope } = await liveFetch<ApiListData<Strategy>>(`/strategies${qs ? `?${qs}` : ""}`)
    return envelope
  },

  async getStrategy(id: string, windowRange: StrategyWindow = "30d"): Promise<ApiEnvelope<StrategyDetail>> {
    if (isTradefiMockEnabled()) {
      return mockTradefiAdapter.getStrategy(id, windowRange)
    }
    const { envelope } = await liveFetch<StrategyDetail>(
      `/strategies/${encodeURIComponent(id)}?window=${windowRange}`,
    )
    return envelope
  },

  async getLeader(id: string): Promise<ApiEnvelope<Leader>> {
    if (isTradefiMockEnabled()) {
      return mockTradefiAdapter.getLeader(id)
    }
    const { envelope } = await liveFetch<Leader>(`/leaders/${encodeURIComponent(id)}`)
    return envelope
  },

  async listLeaders(): Promise<ApiEnvelope<ApiListData<Leader>>> {
    if (isTradefiMockEnabled()) {
      return mockTradefiAdapter.listLeaders()
    }
    // Live backend exposes individual /leaders/{id}; list can be derived from strategies when live
    const stratRes = await this.listStrategies({ kind: "leader" })
    const uniqueLeaderIds = Array.from(
      new Set(stratRes.data.items.map((s) => s.leaderId).filter((id): id is string => Boolean(id))),
    )
    const leaders = (
      await Promise.all(uniqueLeaderIds.map((id) => this.getLeader(id).then((r) => r.data).catch(() => null)))
    ).filter((l): l is Leader => l !== null)
    return {
      ...stratRes,
      data: { items: leaders, nextCursor: null },
    }
  },

  async getPortfolio(): Promise<ApiEnvelope<Portfolio>> {
    if (isTradefiMockEnabled()) {
      return mockTradefiAdapter.getPortfolio()
    }
    const { envelope } = await liveFetch<Portfolio>("/portfolio")
    return envelope
  },

  async getTronWallet(): Promise<ApiEnvelope<TronWalletReadonly>> {
    if (isTradefiMockEnabled()) {
      return mockTradefiAdapter.getTronWallet()
    }
    const { envelope } = await liveFetch<TronWalletReadonly>("/wallet/tron")
    return envelope
  },

  async previewFollow(
    config: FollowConfig,
    options?: { simulateExpired?: boolean },
  ): Promise<ApiEnvelope<FollowPreview>> {
    if (isTradefiMockEnabled()) {
      return mockTradefiAdapter.previewFollow(config, options)
    }
    const { envelope } = await liveFetch<FollowPreview>("/follows/preview", {
      method: "POST",
      idempotencyScope: "follow_preview",
      body: JSON.stringify(config),
    })
    return envelope
  },

  async createFollow(params: {
    previewId: string
    acceptedTermsVersion: string
    channelRef?: string | null
    strategyId?: string
  }): Promise<ApiEnvelope<FollowDetail>> {
    if (isTradefiMockEnabled()) {
      return mockTradefiAdapter.createFollow(params)
    }
    const { envelope } = await liveFetch<FollowDetail>("/follows", {
      method: "POST",
      idempotencyScope: "follow_create",
      body: JSON.stringify({
        previewId: params.previewId,
        acceptedTermsVersion: params.acceptedTermsVersion,
        channelRef: params.channelRef ?? null,
      }),
    })
    return envelope
  },

  async listFollows(): Promise<ApiEnvelope<ApiListData<FollowDetail>>> {
    if (isTradefiMockEnabled()) {
      return mockTradefiAdapter.listFollows()
    }
    const { envelope } = await liveFetch<ApiListData<FollowDetail>>("/follows")
    return envelope
  },

  async getFollow(id: string): Promise<ApiEnvelope<FollowDetail>> {
    if (isTradefiMockEnabled()) {
      return mockTradefiAdapter.getFollow(id)
    }
    const { envelope } = await liveFetch<FollowDetail>(`/follows/${encodeURIComponent(id)}`)
    return envelope
  },

  async actionFollow(
    id: string,
    req: FollowActionRequest,
  ): Promise<{ envelope: ApiEnvelope<FollowDetail>; status: number }> {
    if (isTradefiMockEnabled()) {
      return mockTradefiAdapter.actionFollow(id, req)
    }
    return liveFetch<FollowDetail>(`/follows/${encodeURIComponent(id)}/actions`, {
      method: "POST",
      idempotencyScope: `follow_${req.action}`,
      body: JSON.stringify(req),
    })
  },

  async listOrders(followId?: string): Promise<ApiEnvelope<ApiListData<TradeOrder>>> {
    if (isTradefiMockEnabled()) {
      return mockTradefiAdapter.listOrders(followId)
    }
    const qs = followId ? `?followId=${encodeURIComponent(followId)}` : ""
    const { envelope } = await liveFetch<ApiListData<TradeOrder>>(`/orders${qs}`)
    return envelope
  },

  async listFills(followId?: string): Promise<ApiEnvelope<ApiListData<TradeFill>>> {
    if (isTradefiMockEnabled()) {
      return mockTradefiAdapter.listFills(followId)
    }
    const qs = followId ? `?followId=${encodeURIComponent(followId)}` : ""
    const { envelope } = await liveFetch<ApiListData<TradeFill>>(`/fills${qs}`)
    return envelope
  },

  async listLedger(followId?: string): Promise<ApiEnvelope<ApiListData<LedgerEntry>>> {
    if (isTradefiMockEnabled()) {
      return mockTradefiAdapter.listLedger(followId)
    }
    const qs = followId ? `?followId=${encodeURIComponent(followId)}` : ""
    const { envelope } = await liveFetch<ApiListData<LedgerEntry>>(`/ledger${qs}`)
    return envelope
  },

  async listMyStrategies(): Promise<ApiEnvelope<ApiListData<StrategyDetail>>> {
    if (isTradefiMockEnabled()) {
      const res = await mockTradefiAdapter.getLeader("ldr-alpha-desk")
      return {
        ...res,
        data: { items: (res.data.strategies ?? []) as StrategyDetail[], nextCursor: null },
      }
    }
    const { envelope } = await liveFetch<ApiListData<StrategyDetail>>("/strategies/mine")
    return envelope
  },

  async createStrategy(params: {
    name: string
    kind: StrategyKind
    thesis: string
    lossScenario: string
    signalSourceId: string
  }): Promise<ApiEnvelope<{ id: string; revisionId: string; version: number; status: "draft" }>> {
    if (isTradefiMockEnabled()) {
      return mockTradefiAdapter.createStrategy(params)
    }
    const { envelope } = await liveFetch<{ id: string; revisionId: string; version: number; status: "draft" }>(
      "/strategies",
      {
        method: "POST",
        idempotencyScope: "strategy_create",
        body: JSON.stringify(params),
      },
    )
    return envelope
  },

  async createRevision(
    strategyId: string,
    params: { expectedVersion: number; thesis: string; lossScenario: string },
  ): Promise<ApiEnvelope<{ id: string; revisionId: string; version: number; status: "draft" | "published" }>> {
    if (isTradefiMockEnabled()) {
      return mockTradefiAdapter.createRevision(strategyId, params)
    }
    const { envelope } = await liveFetch<{
      id: string
      revisionId: string
      version: number
      status: "draft" | "published"
    }>(`/strategies/${encodeURIComponent(strategyId)}/revisions`, {
      method: "POST",
      idempotencyScope: "strategy_revision",
      body: JSON.stringify(params),
    })
    return envelope
  },

  async publishStrategy(
    strategyId: string,
    params: { expectedVersion: number; revisionId: string },
  ): Promise<ApiEnvelope<{ id: string; revisionId: string; version: number; status: "published" }>> {
    if (isTradefiMockEnabled()) {
      return mockTradefiAdapter.publishStrategy(strategyId, params)
    }
    const { envelope } = await liveFetch<{
      id: string
      revisionId: string
      version: number
      status: "published"
    }>(`/strategies/${encodeURIComponent(strategyId)}/publish`, {
      method: "POST",
      idempotencyScope: "strategy_publish",
      body: JSON.stringify(params),
    })
    return envelope
  },

  async listStatements(period?: string): Promise<ApiEnvelope<ApiListData<Statement>>> {
    if (isTradefiMockEnabled()) {
      return mockTradefiAdapter.listStatements(period)
    }
    const qs = period && period !== "all" ? `?period=${encodeURIComponent(period)}` : ""
    const { envelope } = await liveFetch<ApiListData<Statement>>(`/statements${qs}`)
    return envelope
  },

  async getStatement(id: string): Promise<ApiEnvelope<Statement>> {
    if (isTradefiMockEnabled()) {
      return mockTradefiAdapter.getStatement(id)
    }
    const { envelope } = await liveFetch<Statement>(`/statements/${encodeURIComponent(id)}`)
    return envelope
  },

  async disputeStatement(
    id: string,
    params: { expectedVersion: number; reason: string },
  ): Promise<ApiEnvelope<{ id: string; status: "disputed" }>> {
    if (isTradefiMockEnabled()) {
      return mockTradefiAdapter.disputeStatement(id, params)
    }
    const { envelope } = await liveFetch<{ id: string; status: "disputed" }>(
      `/statements/${encodeURIComponent(id)}/disputes`,
      {
        method: "POST",
        idempotencyScope: "statement_dispute",
        body: JSON.stringify(params),
      },
    )
    return envelope
  },

  async claimPreview(
    id: string,
    params: { expectedVersion: number },
  ): Promise<ApiEnvelope<ClaimPreview>> {
    if (isTradefiMockEnabled()) {
      return mockTradefiAdapter.claimPreview(id, params)
    }
    const { envelope } = await liveFetch<ClaimPreview>(
      `/statements/${encodeURIComponent(id)}/claim-preview`,
      {
        method: "POST",
        idempotencyScope: "statement_claim_preview",
        body: JSON.stringify(params),
      },
    )
    return envelope
  },
}
