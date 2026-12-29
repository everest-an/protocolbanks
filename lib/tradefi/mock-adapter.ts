/**
 * Development-only mock adapter for Protocol Banks TradeFi v1.
 *
 * PRODUCTION ISOLATION GUARANTEE:
 * - `isTradefiMockEnabled()` ALWAYS returns `false` when `process.env.NODE_ENV === "production"`.
 * - In development/testing, setting `NEXT_PUBLIC_TRADEFI_MOCK_ADAPTER=false` disables this adapter
 *   immediately so the UI calls live `/api/tradefi/v1/*` endpoints (I1 integration).
 * - Never exposes or uses real funds, mainnet keys, or real wallet balances in paper portfolio math.
 */

import type {
  ApiEnvelope,
  ApiErrorPayload,
  ApiListData,
  ClaimPreview,
  Follow,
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
import { computeEstimatedOrderFee } from "./format"

const STATE_STORAGE_KEY = "pb_tradefi_dev_mock_state_v1"
const WALLET_SCENARIO_KEY = "pb_tradefi_dev_wallet_scenario_v1"

export type MockWalletScenario =
  | "connected_nile"
  | "unbound"
  | "wrong_chain"
  | "address_mismatch"
  | "unavailable"

export function isTradefiMockEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return false
  return process.env.NEXT_PUBLIC_TRADEFI_MOCK_ADAPTER !== "false"
}

let inMemoryWalletScenario: MockWalletScenario = "connected_nile"

export function getMockWalletScenario(): MockWalletScenario {
  if (typeof window === "undefined") return inMemoryWalletScenario
  const saved = window.localStorage.getItem(WALLET_SCENARIO_KEY) as MockWalletScenario | null
  if (
    saved === "connected_nile" ||
    saved === "unbound" ||
    saved === "wrong_chain" ||
    saved === "address_mismatch" ||
    saved === "unavailable"
  ) {
    return saved
  }
  return "connected_nile"
}

export function setMockWalletScenario(scenario: MockWalletScenario): void {
  inMemoryWalletScenario = scenario
  if (typeof window === "undefined") return
  window.localStorage.setItem(WALLET_SCENARIO_KEY, scenario)
}

export function resetMockTradefiState(): void {
  if (typeof window === "undefined") return
  window.localStorage.removeItem(STATE_STORAGE_KEY)
  window.localStorage.removeItem(WALLET_SCENARIO_KEY)
}

export class TradefiApiError extends Error {
  status: number
  code: string
  retryable: boolean
  requestId: string

  constructor(status: number, payload: ApiErrorPayload) {
    super(payload.error.message)
    this.name = "TradefiApiError"
    this.status = status
    this.code = payload.error.code
    this.retryable = payload.error.retryable
    this.requestId = payload.requestId
  }
}

function makeRequestId(): string {
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
}

function wrap<T>(data: T, mode: "paper" | "readonly" | "testnet" = "paper"): ApiEnvelope<T> {
  return {
    data,
    requestId: makeRequestId(),
    asOf: new Date().toISOString(),
    mode,
  }
}

function fail(status: number, code: string, message: string, retryable = false): never {
  throw new TradefiApiError(status, {
    error: { code, message, retryable },
    requestId: makeRequestId(),
  })
}

function buildCurve(points: number, startNet: number, endNet: number, endBench: number) {
  const result = []
  const now = Date.now()
  const stepMs = 24 * 60 * 60 * 1000
  for (let i = 0; i < points; i++) {
    const t = points <= 1 ? 1 : i / (points - 1)
    const wave = Math.sin(i * 0.7) * 0.8
    const benchWave = Math.cos(i * 0.5) * 1.1
    const netIndex = Number((startNet + (endNet - startNet) * t + wave * (1 - t * 0.3)).toFixed(2))
    const benchmarkIndex = Number((100 + (endBench - 100) * t + benchWave * (1 - t * 0.3)).toFixed(2))
    result.push({
      at: new Date(now - (points - 1 - i) * stepMs).toISOString().slice(0, 10),
      netIndex,
      benchmarkIndex,
    })
  }
  return result
}

interface MockState {
  strategies: StrategyDetail[]
  leaders: Leader[]
  portfolio: Portfolio
  follows: FollowDetail[]
  orders: TradeOrder[]
  fills: TradeFill[]
  ledger: LedgerEntry[]
  statements: Statement[]
  previews: Record<string, FollowPreview>
}

function createInitialState(): MockState {
  const nowIso = new Date().toISOString()
  const staleIso = new Date(Date.now() - 36 * 60 * 60 * 1000).toISOString()

  const strategies: StrategyDetail[] = [
    {
      id: "strat-btc-trend-v1",
      name: "BTC Spot Trend · 低回撤趋势",
      kind: "rules",
      leaderId: "ldr-alpha-desk",
      leaderName: "Alpha Desk Quant",
      leaderVerified: true,
      revisionId: "rev-1",
      version: 1,
      status: "published",
      risk: "low",
      riskSummary: "单边现货无杠杆，震荡市可能连续小幅止损；最大单笔不超过 20% 预算",
      source: "paper",
      startedAt: "2026-09-28T00:00:00Z",
      days: 92,
      netReturnBps: 1180,
      maxDrawdownBps: 420,
      updatedAt: nowIso,
      thesis:
        "基于 BTC/USDT 日线与 4H 动量过滤器，仅在趋势确认后按目标仓位比例分批配置现货，不加杠杆、不做空，高波动期自动降仓至 0%。",
      lossScenario:
        "在宽幅无趋势震荡行情中，频繁触发趋势反转信号将导致连续小额滑点与双边 2 bps 费用磨损；极端闪崩时无法保证按预设止损价成交。",
      feeBps: 2,
      curve: buildCurve(30, 100, 111.8, 106.4),
      capacityRemaining: "450000.000000",
    },
    {
      id: "strat-btc-alloc-v1",
      name: "BTC Core Rebalance · 低换手配置",
      kind: "rules",
      leaderId: "ldr-alpha-desk",
      leaderName: "Alpha Desk Quant",
      leaderVerified: true,
      revisionId: "rev-3",
      version: 3,
      status: "published",
      risk: "low",
      riskSummary: "周频再平衡，月均换手低于 1 倍；单边熊市中净值随 BTC 现货回撤",
      source: "backtest",
      startedAt: "2026-06-27T00:00:00Z",
      days: 185,
      netReturnBps: 640,
      maxDrawdownBps: 310,
      updatedAt: nowIso,
      thesis:
        "面向低换手配置者的 BTC/USDT 现货仓位管理规则：每周根据波动率区间在 0%–40% 仓位间调仓，减少无效交易成本。",
      lossScenario:
        "持续阴跌行情中，即使仓位控制在 40% 以内，现货持仓仍会产生阶段性浮亏；标注为回测样本，不代表未来实盘收益。",
      feeBps: 2,
      curve: buildCurve(30, 100, 106.4, 104.2),
      capacityRemaining: "800000.000000",
    },
    {
      id: "strat-btc-breakout-v2",
      name: "BTC Momentum Leader · 真人波段信号",
      kind: "leader",
      leaderId: "ldr-lin",
      leaderName: "Lin Macro Signals",
      leaderVerified: true,
      revisionId: "rev-2",
      version: 2,
      status: "published",
      risk: "medium",
      riskSummary: "已授权真人带单员，信号依赖主观宏观判断，存在连续误判与回撤放大风险",
      source: "paper",
      startedAt: "2026-10-26T00:00:00Z",
      days: 64,
      netReturnBps: 1540,
      maxDrawdownBps: 890,
      updatedAt: nowIso,
      thesis:
        "由已核验作者 Lin 发布的 BTC/USDT 现货波段信号，结合链上流动性与利率事件窗口调整 0%–60% 现货目标仓位。",
      lossScenario:
        "若宏观事件反向冲击或连续假突破，净值可能在短期内回撤超过 8%–10%（含亏损样本 -1.00% 回放场景），触发跟随者亏损暂停阈值后将停止新开仓。",
      feeBps: 2,
      curve: buildCurve(30, 100, 115.4, 106.4),
      capacityRemaining: "120000.000000",
    },
    {
      id: "strat-btc-vol-v1",
      name: "BTC Volatility Capture · 高波捕捉",
      kind: "leader",
      leaderId: "ldr-chen",
      leaderName: "Chen Desk",
      leaderVerified: true,
      revisionId: "rev-1",
      version: 1,
      status: "published",
      risk: "high",
      riskSummary: "高换手高频信号，累计手续费与滑点显著；近期处于净值回撤期",
      source: "testnet",
      startedAt: "2026-11-21T00:00:00Z",
      days: 38,
      netReturnBps: -320,
      maxDrawdownBps: 1460,
      updatedAt: staleIso,
      thesis:
        "围绕 BTC/USDT 短期突破与回归结构高频调整目标仓位，仅适合能承受双位数回撤与较高换手成本的模拟体验者。",
      lossScenario:
        "高换手会放大双边 2 bps 费用与滑点损耗；本策略近 30 日为负收益（-3.20%），历史最差回撤 14.60%，且数据更新时间超过 24 小时（陈旧提醒）。",
      feeBps: 2,
      curve: buildCurve(30, 100, 96.8, 106.4),
      capacityRemaining: "50000.000000",
    },
    {
      id: "strat-btc-new-nodata",
      name: "BTC Regime Guard · 新发观察策略",
      kind: "rules",
      leaderId: "ldr-alpha-desk",
      leaderName: "Alpha Desk Quant",
      leaderVerified: true,
      revisionId: "rev-1",
      version: 1,
      status: "published",
      risk: "medium",
      riskSummary: "上线仅 4 天，未满 7 日统计窗口，不外推历史收益",
      source: "paper",
      startedAt: "2026-12-25T00:00:00Z",
      days: 4,
      netReturnBps: null,
      maxDrawdownBps: null,
      reason: "运行不满 7 日窗口，不外推收益与最大回撤",
      updatedAt: nowIso,
      thesis: "新发布的 BTC/USDT 现货体制切换策略，当前处于首周模拟观察期，所有窗口指标均按规范显示为缺失（--）。",
      lossScenario: "缺乏足够样本期验证回撤上限，建议先观望或以极小模拟预算试用。",
      feeBps: 2,
      curve: buildCurve(4, 100, 100.3, 100.1),
      capacityRemaining: "300000.000000",
    },
  ]

  const leaders: Leader[] = [
    {
      id: "ldr-alpha-desk",
      displayName: "Alpha Desk Quant",
      verified: true,
      strategies: strategies.filter((s) => s.leaderId === "ldr-alpha-desk"),
    },
    {
      id: "ldr-lin",
      displayName: "Lin Macro Signals",
      verified: true,
      strategies: strategies.filter((s) => s.leaderId === "ldr-lin"),
    },
    {
      id: "ldr-chen",
      displayName: "Chen Desk",
      verified: true,
      strategies: strategies.filter((s) => s.leaderId === "ldr-chen"),
    },
    {
      id: "ldr-watch-0x9f",
      displayName: "0x9f2a…4c81 (公开观察地址)",
      verified: false,
      watchOnlyNote: "未获作者授权的公开地址仅作观察，不作为带单员，不可发起跟单。",
      strategies: [],
    },
  ]

  // Fixed replay fixtures strictly matching docs/tradefi/API.md
  const orders: TradeOrder[] = [
    // Replay 1: Win sample (1000 USDT -> 1009.958000)
    {
      id: "ord-win-1",
      signalId: "sig-rev1-001",
      followId: "flw-replay-win",
      side: "buy",
      qty: "0.00100000",
      filledQty: "0.00100000",
      status: "filled",
      price: "100000.000000",
      at: "2026-12-27T08:00:00Z",
    },
    {
      id: "ord-win-2",
      signalId: "sig-rev1-002",
      followId: "flw-replay-win",
      side: "sell",
      qty: "0.00100000",
      filledQty: "0.00100000",
      status: "filled",
      price: "110000.000000",
      at: "2026-12-28T08:00:00Z",
    },
    // Replay 2: Loss sample (1000 USDT -> 989.962000)
    {
      id: "ord-loss-1",
      signalId: "sig-rev2-001",
      followId: "flw-replay-loss",
      side: "buy",
      qty: "0.00100000",
      filledQty: "0.00100000",
      status: "filled",
      price: "100000.000000",
      at: "2026-12-27T10:00:00Z",
    },
    {
      id: "ord-loss-2",
      signalId: "sig-rev2-002",
      followId: "flw-replay-loss",
      side: "sell",
      qty: "0.00100000",
      filledQty: "0.00100000",
      status: "filled",
      price: "90000.000000",
      at: "2026-12-28T10:00:00Z",
    },
    // Replay 3: Partial fill + open cancel-pending + rejected order (stopping with residual)
    {
      id: "ord-part-1",
      signalId: "sig-rev1-003",
      followId: "flw-stopping-residual",
      side: "buy",
      qty: "0.00100000",
      filledQty: "0.00040000",
      status: "partial",
      price: "100000.000000",
      at: "2026-12-28T14:00:00Z",
    },
    {
      id: "ord-open-cancel",
      signalId: "sig-rev1-004",
      followId: "flw-stopping-residual",
      side: "sell",
      qty: "0.00040000",
      filledQty: "0.00000000",
      status: "open",
      price: "101500.000000",
      at: "2026-12-29T02:30:00Z",
    },
    {
      id: "ord-rej-1",
      signalId: "sig-rev1-005",
      followId: "flw-stopping-residual",
      side: "buy",
      qty: "0.00250000",
      filledQty: "0.00000000",
      status: "rejected",
      price: "102000.000000",
      at: "2026-12-28T16:00:00Z",
    },
  ]

  const fills: TradeFill[] = [
    {
      id: "fill-win-1",
      orderId: "ord-win-1",
      followId: "flw-replay-win",
      qty: "0.00100000",
      price: "100000.000000",
      serviceFee: "0.020000",
      venueFee: "0.000000",
      at: "2026-12-27T08:00:02Z",
    },
    {
      id: "fill-win-2",
      orderId: "ord-win-2",
      followId: "flw-replay-win",
      qty: "0.00100000",
      price: "110000.000000",
      serviceFee: "0.022000",
      venueFee: "0.000000",
      at: "2026-12-28T08:00:03Z",
    },
    {
      id: "fill-loss-1",
      orderId: "ord-loss-1",
      followId: "flw-replay-loss",
      qty: "0.00100000",
      price: "100000.000000",
      serviceFee: "0.020000",
      venueFee: "0.000000",
      at: "2026-12-27T10:00:02Z",
    },
    {
      id: "fill-loss-2",
      orderId: "ord-loss-2",
      followId: "flw-replay-loss",
      qty: "0.00100000",
      price: "90000.000000",
      serviceFee: "0.018000",
      venueFee: "0.000000",
      at: "2026-12-28T10:00:04Z",
    },
    {
      id: "fill-part-1",
      orderId: "ord-part-1",
      followId: "flw-stopping-residual",
      qty: "0.00040000",
      price: "100000.000000",
      serviceFee: "0.008000",
      venueFee: "0.000000",
      at: "2026-12-28T14:00:05Z",
    },
  ]

  const ledger: LedgerEntry[] = [
    { id: "led-1", fillId: null, followId: "flw-replay-win", asset: "USDT", delta: "1000.000000", type: "paper_budget_alloc", at: "2026-12-27T07:50:00Z" },
    { id: "led-2", fillId: "fill-win-1", followId: "flw-replay-win", asset: "USDT", delta: "-100.000000", type: "spot_buy_notional", at: "2026-12-27T08:00:02Z" },
    { id: "led-3", fillId: "fill-win-1", followId: "flw-replay-win", asset: "USDT", delta: "-0.020000", type: "service_fee", at: "2026-12-27T08:00:02Z" },
    { id: "led-4", fillId: "fill-win-1", followId: "flw-replay-win", asset: "BTC", delta: "0.00100000", type: "spot_buy_fill", at: "2026-12-27T08:00:02Z" },
    { id: "led-5", fillId: "fill-win-2", followId: "flw-replay-win", asset: "BTC", delta: "-0.00100000", type: "spot_sell_fill", at: "2026-12-28T08:00:03Z" },
    { id: "led-6", fillId: "fill-win-2", followId: "flw-replay-win", asset: "USDT", delta: "110.000000", type: "spot_sell_notional", at: "2026-12-28T08:00:03Z" },
    { id: "led-7", fillId: "fill-win-2", followId: "flw-replay-win", asset: "USDT", delta: "-0.022000", type: "service_fee", at: "2026-12-28T08:00:03Z" },
    { id: "led-8", fillId: "fill-loss-1", followId: "flw-replay-loss", asset: "USDT", delta: "-100.020000", type: "spot_buy_with_fee", at: "2026-12-27T10:00:02Z" },
    { id: "led-9", fillId: "fill-loss-2", followId: "flw-replay-loss", asset: "USDT", delta: "89.982000", type: "spot_sell_net", at: "2026-12-28T10:00:04Z" },
    { id: "led-10", fillId: "fill-part-1", followId: "flw-stopping-residual", asset: "USDT", delta: "-40.008000", type: "spot_buy_partial_with_fee", at: "2026-12-28T14:00:05Z" },
    { id: "led-11", fillId: "fill-part-1", followId: "flw-stopping-residual", asset: "BTC", delta: "0.00040000", type: "spot_buy_partial_fill", at: "2026-12-28T14:00:05Z" },
  ]

  const follows: FollowDetail[] = [
    {
      id: "flw-replay-win",
      version: 2,
      strategyId: "strat-btc-trend-v1",
      strategyName: "BTC Spot Trend · 低回撤趋势",
      status: "active",
      createdAt: "2026-12-27T07:50:00Z",
      residualQty: "0.00000000",
      config: {
        revisionId: "rev-1",
        budget: "1000.000000",
        symbol: "BTC/USDT",
        maxOrder: "200.000000",
        maxPosition: "1000.000000",
        maxSlippageBps: 30,
        lossLimitBps: 1000,
        entry: "next_signal",
      },
      openOrders: [],
      positionQty: "0.00000000",
      netPnl: "9.958000",
      fees: "0.042000",
      lastSignalAt: "2026-12-28T08:00:00Z",
      skipReason: null,
      authorReturnBps: 100,
      followerReturnBps: 99,
    },
    {
      id: "flw-replay-loss",
      version: 2,
      strategyId: "strat-btc-breakout-v2",
      strategyName: "BTC Momentum Leader · 真人波段信号",
      status: "paused",
      createdAt: "2026-12-27T09:45:00Z",
      residualQty: "0.00000000",
      config: {
        revisionId: "rev-2",
        budget: "1000.000000",
        symbol: "BTC/USDT",
        maxOrder: "200.000000",
        maxPosition: "1000.000000",
        maxSlippageBps: 30,
        lossLimitBps: 1000,
        entry: "next_signal",
      },
      openOrders: [],
      positionQty: "0.00000000",
      netPnl: "-10.038000",
      fees: "0.038000",
      lastSignalAt: "2026-12-28T10:00:00Z",
      skipReason: "用户手动暂停开仓，保留历史记录等待恢复",
      authorReturnBps: -100,
      followerReturnBps: -100,
    },
    {
      id: "flw-stopping-residual",
      version: 3,
      strategyId: "strat-btc-trend-v1",
      strategyName: "BTC Spot Trend · 低回撤趋势",
      status: "stopping",
      createdAt: "2026-12-28T13:30:00Z",
      residualQty: "0.00040000",
      config: {
        revisionId: "rev-1",
        budget: "500.000000",
        symbol: "BTC/USDT",
        maxOrder: "100.000000",
        maxPosition: "500.000000",
        maxSlippageBps: 30,
        lossLimitBps: 800,
        entry: "next_signal",
      },
      openOrders: orders.filter((o) => o.followId === "flw-stopping-residual" && o.status === "open"),
      positionQty: "0.00040000",
      netPnl: "0.592000",
      fees: "0.008000",
      lastSignalAt: "2026-12-29T02:30:00Z",
      skipReason: "挂单撤单与平仓确认中，仍有 0.00040000 BTC 残余仓位，尚未完成平仓",
      authorReturnBps: 15,
      followerReturnBps: 12,
    },
  ]

  // Account cash/equity strictly separated from TRON wallet balance!
  // Initial 5,000.000000 paper USDT; reserved 2,500.000000 across 3 follows; available 2,500.000000
  const portfolio: Portfolio = {
    currency: "USDT",
    cash: "4959.912000",
    reservedCash: "2500.000000",
    availableCash: "2459.912000",
    equity: "5000.512000",
    netPnl: "0.512000",
    dayPnl: "-0.080000",
    positions: [
      {
        followId: "flw-stopping-residual",
        symbol: "BTC/USDT",
        qty: "0.00040000",
        mark: "101500.000000",
      },
    ],
    fees: "0.088000",
  }

  // Exact SETTLEMENT.md C2 matrix numbers (in 6-decimal USDT strings)
  const statements: Statement[] = [
    {
      id: "stmt-2026-11-author-ch",
      version: 2,
      period: "2026-11",
      role: "author",
      currency: "USDT",
      gross: "0.042000",
      adjustments: "0.000000",
      costs: "0.000000",
      eligible: "0.042000",
      shareBps: 3000,
      payable: "0.012600",
      platformRetained: "0.023100",
      channelAttributed: true,
      status: "funded",
      batchId: "batch-nile-202611-01",
      entitlementId: "ent-202611-author-001",
      txId: null,
      recipientAddress: "TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf",
    },
    {
      id: "stmt-2026-11-channel",
      version: 2,
      period: "2026-11",
      role: "channel",
      currency: "USDT",
      gross: "0.042000",
      adjustments: "0.000000",
      costs: "0.000000",
      eligible: "0.042000",
      shareBps: 1500,
      payable: "0.006300",
      platformRetained: "0.023100",
      channelAttributed: true,
      status: "funded",
      batchId: "batch-nile-202611-01",
      entitlementId: "ent-202611-channel-001",
      txId: null,
      recipientAddress: "TNPeeaaFB7K9cmo4uQpcU32zGK8G1NYqeL",
    },
    {
      id: "stmt-2026-12-author-direct",
      version: 1,
      period: "2026-12",
      role: "author",
      currency: "USDT",
      gross: "0.042000",
      adjustments: "0.000000",
      costs: "0.000000",
      eligible: "0.042000",
      shareBps: 3000,
      payable: "0.012600",
      platformRetained: "0.029400",
      channelAttributed: false,
      status: "review",
      batchId: null,
      entitlementId: null,
      txId: null,
      recipientAddress: "TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf",
    },
    {
      id: "stmt-2026-10-pending",
      version: 1,
      period: "2026-10",
      role: "author",
      currency: "USDT",
      gross: "0.015000",
      adjustments: "0.000000",
      costs: "0.000000",
      eligible: "0.000000",
      shareBps: 3000,
      payable: "0.000000",
      platformRetained: "0.000000",
      channelAttributed: false,
      status: "pending",
      batchId: null,
      entitlementId: null,
      txId: null,
      recipientAddress: "TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf",
    },
    {
      id: "stmt-2026-09-disputed",
      version: 3,
      period: "2026-09",
      role: "channel",
      currency: "USDT",
      gross: "0.042000",
      adjustments: "0.000000",
      costs: "0.000000",
      eligible: "0.042000",
      shareBps: 1500,
      payable: "0.006300",
      platformRetained: "0.023100",
      channelAttributed: true,
      status: "disputed",
      disputeReason: "渠道归因口径复核中，冻结等待重新出单",
      batchId: null,
      entitlementId: null,
      txId: null,
      recipientAddress: "TNPeeaaFB7K9cmo4uQpcU32zGK8G1NYqeL",
    },
  ]

  return {
    strategies,
    leaders,
    portfolio,
    follows,
    orders,
    fills,
    ledger,
    statements,
    previews: {},
  }
}

function loadState(): MockState {
  if (typeof window === "undefined") return createInitialState()
  try {
    const raw = window.localStorage.getItem(STATE_STORAGE_KEY)
    if (!raw) {
      const initial = createInitialState()
      window.localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(initial))
      return initial
    }
    return JSON.parse(raw) as MockState
  } catch {
    return createInitialState()
  }
}

function saveState(state: MockState): void {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // ignore storage errors
  }
}

export const mockTradefiAdapter = {
  async listStrategies(params?: {
    kind?: StrategyKind | "all"
    risk?: StrategyRisk | "all"
    minDays?: number
    maxDrawdownBps?: number
    q?: string
    window?: StrategyWindow
    sort?: StrategySort
  }): Promise<ApiEnvelope<ApiListData<Strategy>>> {
    const state = loadState()
    let items = state.strategies.filter((s) => s.status === "published")

    if (params?.kind && params.kind !== "all") {
      items = items.filter((s) => s.kind === params.kind)
    }
    if (params?.risk && params.risk !== "all") {
      items = items.filter((s) => s.risk === params.risk)
    }
    if (params?.minDays && params.minDays > 0) {
      items = items.filter((s) => s.days !== null && s.days >= params.minDays!)
    }
    if (params?.maxDrawdownBps !== undefined && params.maxDrawdownBps > 0) {
      items = items.filter(
        (s) => s.maxDrawdownBps !== null && s.maxDrawdownBps <= params.maxDrawdownBps!,
      )
    }
    if (params?.q && params.q.trim()) {
      const q = params.q.trim().toLowerCase()
      items = items.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.id.toLowerCase().includes(q) ||
          (s.leaderName && s.leaderName.toLowerCase().includes(q)),
      )
    }

    const sort = params?.sort || "drawdown"
    items = [...items].sort((a, b) => {
      if (sort === "drawdown") {
        // Default: drawdown ascending, missing placed last, tie-break by id
        if (a.maxDrawdownBps === null && b.maxDrawdownBps === null) return a.id.localeCompare(b.id)
        if (a.maxDrawdownBps === null) return 1
        if (b.maxDrawdownBps === null) return -1
        if (a.maxDrawdownBps !== b.maxDrawdownBps) return a.maxDrawdownBps - b.maxDrawdownBps
        return a.id.localeCompare(b.id)
      }
      if (sort === "age") {
        if (a.days === null && b.days === null) return a.id.localeCompare(b.id)
        if (a.days === null) return 1
        if (b.days === null) return -1
        if (a.days !== b.days) return b.days - a.days
        return a.id.localeCompare(b.id)
      }
      // netReturn descending, missing placed last
      if (a.netReturnBps === null && b.netReturnBps === null) return a.id.localeCompare(b.id)
      if (a.netReturnBps === null) return 1
      if (b.netReturnBps === null) return -1
      if (a.netReturnBps !== b.netReturnBps) return b.netReturnBps - a.netReturnBps
      return a.id.localeCompare(b.id)
    })

    return wrap({ items, nextCursor: null }, "paper")
  },

  async getStrategy(id: string, windowRange: StrategyWindow = "30d"): Promise<ApiEnvelope<StrategyDetail>> {
    const state = loadState()
    const found = state.strategies.find((s) => s.id === id)
    if (!found || found.status !== "published") {
      fail(404, "STRATEGY_NOT_FOUND", "该策略不存在或尚未公开。")
    }
    const pts = windowRange === "7d" ? 7 : windowRange === "90d" ? 90 : 30
    const actualPts = Math.min(pts, Math.max(found.days ?? 0, 2))
    const endNet = found.netReturnBps !== null ? 100 + found.netReturnBps / 100 : 100.3
    const endBench = windowRange === "7d" ? 101.8 : windowRange === "90d" ? 114.2 : 106.4
    return wrap(
      {
        ...found,
        curve: buildCurve(actualPts, 100, endNet, endBench),
      },
      "paper",
    )
  },

  async getLeader(id: string): Promise<ApiEnvelope<Leader>> {
    const state = loadState()
    const leader = state.leaders.find((l) => l.id === id)
    if (!leader) {
      fail(404, "LEADER_NOT_FOUND", "作者或观察地址不存在。")
    }
    const latestStrategies = state.strategies.filter((s) => s.leaderId === id)
    return wrap({ ...leader, strategies: latestStrategies }, "paper")
  },

  async listLeaders(): Promise<ApiEnvelope<ApiListData<Leader>>> {
    const state = loadState()
    const hydrated = state.leaders.map((leader) => ({
      ...leader,
      strategies: state.strategies.filter((s) => s.leaderId === leader.id && s.status === "published"),
    }))
    return wrap({ items: hydrated, nextCursor: null }, "paper")
  },

  async getPortfolio(): Promise<ApiEnvelope<Portfolio>> {
    const state = loadState()
    return wrap(state.portfolio, "paper")
  },

  async getTronWallet(): Promise<ApiEnvelope<TronWalletReadonly>> {
    const scenario = getMockWalletScenario()
    if (scenario === "unbound") {
      fail(409, "WALLET_UNBOUND", "当前账户尚未绑定 TronLink 钱包，请先完成只读地址绑定（不会计入模拟本金）。")
    }
    if (scenario === "unavailable") {
      fail(503, "UPSTREAM_UNAVAILABLE", "TRON 节点查询暂不可用，请稍后重试。", true)
    }
    if (scenario === "wrong_chain") {
      return wrap(
        {
          address: "TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf",
          network: "tron-mainnet",
          token: "USDT",
          balance: "1842.500000",
          blockHeight: 68104219,
          asOf: new Date().toISOString(),
        },
        "readonly",
      )
    }
    if (scenario === "address_mismatch") {
      return wrap(
        {
          address: "TMismatchWallet8888888888888888888",
          network: "tron-nile",
          token: "tUSDT",
          balance: "320.000000",
          blockHeight: 52910510,
          asOf: new Date().toISOString(),
        },
        "readonly",
      )
    }
    return wrap(
      {
        address: "TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf",
        network: "tron-nile",
        token: "tUSDT",
        balance: "2500.000000",
        blockHeight: 52910482,
        asOf: new Date().toISOString(),
      },
      "readonly",
    )
  },

  async previewFollow(
    config: FollowConfig,
    options?: { simulateExpired?: boolean },
  ): Promise<ApiEnvelope<FollowPreview>> {
    const state = loadState()
    const budgetNum = Number(config.budget)
    const maxOrderNum = Number(config.maxOrder)
    const maxPosNum = Number(config.maxPosition)
    const availNum = Number(state.portfolio.availableCash)

    if (!Number.isFinite(budgetNum) || budgetNum <= 0) {
      fail(422, "INVALID_BUDGET", "模拟预算必须大于 0 USDT。")
    }
    if (budgetNum > availNum) {
      fail(
        422,
        "BUDGET_EXCEEDS_AVAILABLE",
        `模拟预算 ${budgetNum.toFixed(2)} USDT 超过可用模拟余额 ${availNum.toFixed(2)} USDT。`,
      )
    }
    if (!Number.isFinite(maxOrderNum) || maxOrderNum <= 0 || maxOrderNum > budgetNum) {
      fail(422, "MAX_ORDER_EXCEEDS_BUDGET", "单笔限额必须大于 0 且不超过跟随预算。")
    }
    if (!Number.isFinite(maxPosNum) || maxPosNum <= 0 || maxPosNum > budgetNum) {
      fail(422, "MAX_POSITION_EXCEEDS_BUDGET", "最大持仓上限不能超过跟随预算。")
    }
    if (config.lossLimitBps < 100 || config.lossLimitBps > 5000) {
      fail(422, "INVALID_LOSS_LIMIT", "亏损暂停阈值需在 1.00%（100 bps）至 50.00%（5000 bps）之间。")
    }

    const feeBps = 2
    const previewId = `prv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
    const expiresAt = options?.simulateExpired
      ? new Date(Date.now() - 60_000).toISOString()
      : new Date(Date.now() + 5 * 60_000).toISOString()

    const preview: FollowPreview = {
      previewId,
      expiresAt,
      config: {
        ...config,
        budget: budgetNum.toFixed(6),
        maxOrder: maxOrderNum.toFixed(6),
        maxPosition: maxPosNum.toFixed(6),
      },
      termsVersion: "paper-v0.3-2026-12",
      feeBps,
      estimatedMaxOrderFee: computeEstimatedOrderFee(maxOrderNum.toFixed(6), feeBps),
    }

    state.previews[previewId] = preview
    saveState(state)
    return wrap(preview, "paper")
  },

  async createFollow(params: {
    previewId: string
    acceptedTermsVersion: string
    channelRef?: string | null
    strategyId?: string
  }): Promise<ApiEnvelope<FollowDetail>> {
    const state = loadState()
    const preview = state.previews[params.previewId]
    if (!preview) {
      fail(409, "PREVIEW_NOT_FOUND", "跟随预览不存在，请重新计算费用预览。")
    }
    if (Date.parse(preview.expiresAt) < Date.now()) {
      fail(409, "PREVIEW_EXPIRED", "当前费用与风险预览已过期，请重新生成预览后再确认。")
    }
    if (params.acceptedTermsVersion !== preview.termsVersion) {
      fail(422, "TERMS_NOT_ACCEPTED", "必须明确勾选并同意当前风险披露与费用条款后才能启用模拟跟随。")
    }

    const budgetNum = Number(preview.config.budget)
    const availNum = Number(state.portfolio.availableCash)
    if (budgetNum > availNum) {
      fail(422, "BUDGET_EXCEEDS_AVAILABLE", "可用模拟余额已变化，不足以预占该预算，请重新预览。")
    }

    const matchedStrategy =
      state.strategies.find((s) => s.id === params.strategyId) ||
      state.strategies.find((s) => s.revisionId === preview.config.revisionId)

    const followId = `flw_${Date.now().toString(36)}`
    const newFollow: FollowDetail = {
      id: followId,
      version: 1,
      strategyId: matchedStrategy?.id || "strat-btc-trend-v1",
      strategyName: matchedStrategy?.name || "BTC Spot Trend · 低回撤趋势",
      config: preview.config,
      status: "active",
      createdAt: new Date().toISOString(),
      residualQty: "0.00000000",
      openOrders: [],
      positionQty: "0.00000000",
      netPnl: "0.000000",
      fees: "0.000000",
      lastSignalAt: null,
      skipReason: "已就绪：仅跟随启用后的首个新信号，绝不自动追单历史仓位。",
      authorReturnBps: 0,
      followerReturnBps: 0,
    }

    state.follows.unshift(newFollow)
    state.portfolio.reservedCash = (Number(state.portfolio.reservedCash) + budgetNum).toFixed(6)
    state.portfolio.availableCash = (Number(state.portfolio.cash) - Number(state.portfolio.reservedCash)).toFixed(6)
    state.ledger.unshift({
      id: `led_${Date.now().toString(36)}`,
      fillId: null,
      followId,
      asset: "USDT",
      delta: budgetNum.toFixed(6),
      type: "paper_budget_reserve",
      at: new Date().toISOString(),
    })
    delete state.previews[params.previewId]
    saveState(state)
    return wrap(newFollow, "paper")
  },

  async listFollows(): Promise<ApiEnvelope<ApiListData<FollowDetail>>> {
    const state = loadState()
    return wrap({ items: state.follows, nextCursor: null }, "paper")
  },

  async getFollow(id: string): Promise<ApiEnvelope<FollowDetail>> {
    const state = loadState()
    const follow = state.follows.find((f) => f.id === id)
    if (!follow) {
      fail(404, "FOLLOW_NOT_FOUND", "未找到该模拟跟随记录。")
    }
    const openOrders = state.orders.filter(
      (o) => o.followId === id && (o.status === "pending" || o.status === "open" || o.status === "partial"),
    )
    return wrap({ ...follow, openOrders }, "paper")
  },

  async actionFollow(
    id: string,
    req: FollowActionRequest,
  ): Promise<{ envelope: ApiEnvelope<FollowDetail>; status: 200 | 202 }> {
    const state = loadState()
    const idx = state.follows.findIndex((f) => f.id === id)
    if (idx === -1) {
      fail(404, "FOLLOW_NOT_FOUND", "未找到该模拟跟随记录。")
    }
    const current = state.follows[idx]
    if (req.expectedVersion !== current.version) {
      fail(409, "VERSION_CONFLICT", "跟随状态已被更新，请刷新后重试。", true)
    }

    if (req.action === "pause") {
      if (current.status !== "active") {
        fail(409, "INVALID_STATE_TRANSITION", "只有运行中的跟随才能暂停。")
      }
      const updated: FollowDetail = {
        ...current,
        version: current.version + 1,
        status: "paused",
        skipReason: "已暂停：已撤销未成交开仓挂单，保留现有持仓（暂停不等于已平仓）。",
      }
      state.follows[idx] = updated
      saveState(state)
      return { envelope: wrap(updated, "paper"), status: 200 }
    }

    if (req.action === "resume") {
      if (current.status === "stopped" || current.status === "stopping") {
        fail(409, "STOPPED_CANNOT_RESUME", "已停止或正在停止中的跟随不可恢复，请重新创建跟随。")
      }
      if (current.status !== "paused") {
        fail(409, "INVALID_STATE_TRANSITION", "只有已暂停的跟随才能恢复。")
      }
      const updated: FollowDetail = {
        ...current,
        version: current.version + 1,
        status: "active",
        skipReason: "已恢复：仅接收恢复后的新信号，不补买暂停期间错过的仓位。",
      }
      state.follows[idx] = updated
      saveState(state)
      return { envelope: wrap(updated, "paper"), status: 200 }
    }

    // stop action
    if (!req.exit) {
      fail(400, "EXIT_MODE_REQUIRED", "停止跟随时必须明确选择持仓处理方式（保留或平仓）。")
    }
    if (current.status === "stopped") {
      fail(409, "ALREADY_STOPPED", "该跟随已经完成停止。")
    }

    const hasOpenOrders = current.openOrders.length > 0 || Number(current.positionQty) > 0
    if (req.exit === "close" && hasOpenOrders) {
      // Per API.md & GEMINI.md: pending orders/position returns 202 and stays `stopping` across refreshes!
      const updated: FollowDetail = {
        ...current,
        version: current.version + 1,
        status: "stopping",
        residualQty: current.positionQty,
        skipReason: `撤单与平仓处理中（HTTP 202）：仍有 ${current.positionQty} BTC 待核实平仓，未完成前不会标记为已平仓。`,
      }
      state.follows[idx] = updated
      saveState(state)
      return { envelope: wrap(updated, "paper"), status: 202 }
    }

    const updated: FollowDetail = {
      ...current,
      version: current.version + 1,
      status: "stopped",
      residualQty: req.exit === "keep" ? current.positionQty : "0.00000000",
      skipReason:
        req.exit === "keep" && Number(current.positionQty) > 0
          ? `已停止跟随：剩余 ${current.positionQty} BTC 已归入个人模拟持仓，请自行管理。`
          : "已停止跟随：无挂单与残余仓位，未使用预算已释放。",
    }
    state.follows[idx] = updated
    // Release unused budget back to availableCash
    const budgetNum = Number(current.config.budget)
    state.portfolio.reservedCash = Math.max(0, Number(state.portfolio.reservedCash) - budgetNum).toFixed(6)
    state.portfolio.availableCash = (Number(state.portfolio.cash) - Number(state.portfolio.reservedCash)).toFixed(6)
    saveState(state)
    return { envelope: wrap(updated, "paper"), status: 200 }
  },

  async listOrders(followId?: string): Promise<ApiEnvelope<ApiListData<TradeOrder>>> {
    const state = loadState()
    const items = followId ? state.orders.filter((o) => o.followId === followId) : state.orders
    return wrap({ items, nextCursor: null }, "paper")
  },

  async listFills(followId?: string): Promise<ApiEnvelope<ApiListData<TradeFill>>> {
    const state = loadState()
    const items = followId ? state.fills.filter((f) => f.followId === followId) : state.fills
    return wrap({ items, nextCursor: null }, "paper")
  },

  async listLedger(followId?: string): Promise<ApiEnvelope<ApiListData<LedgerEntry>>> {
    const state = loadState()
    const items = followId ? state.ledger.filter((l) => l.followId === followId) : state.ledger
    return wrap({ items, nextCursor: null }, "paper")
  },

  // Creator endpoints (F3)
  async createStrategy(params: {
    name: string
    kind: StrategyKind
    thesis: string
    lossScenario: string
    signalSourceId: string
  }): Promise<ApiEnvelope<{ id: string; revisionId: string; version: number; status: "draft" }>> {
    if (!params.signalSourceId.trim() || params.signalSourceId.toLowerCase().includes("unverified")) {
      fail(403, "UNVERIFIED_SIGNAL_SOURCE", "信号来源尚未通过核验，无法创建或发布策略。")
    }
    const state = loadState()
    const id = `strat-custom-${Date.now().toString(36)}`
    const revisionId = `rev-${id}-1`
    const nowIso = new Date().toISOString()
    const created: StrategyDetail = {
      id,
      name: params.name.trim(),
      kind: params.kind,
      leaderId: "ldr-alpha-desk",
      leaderName: "Alpha Desk Quant",
      leaderVerified: true,
      revisionId,
      version: 1,
      status: "draft",
      risk: "medium",
      riskSummary: "新创建草稿策略，发布前不会进入公开广场",
      source: "paper",
      startedAt: nowIso,
      days: 0,
      netReturnBps: null,
      maxDrawdownBps: null,
      reason: "新策略尚无历史运行样本",
      updatedAt: nowIso,
      thesis: params.thesis.trim(),
      lossScenario: params.lossScenario.trim(),
      feeBps: 2,
      curve: [],
      capacityRemaining: "100000.000000",
    }
    state.strategies.unshift(created)
    saveState(state)
    return wrap({ id, revisionId, version: 1, status: "draft" }, "paper")
  },

  async createRevision(
    strategyId: string,
    params: { expectedVersion: number; thesis: string; lossScenario: string },
  ): Promise<ApiEnvelope<{ id: string; revisionId: string; version: number; status: "draft" | "published" }>> {
    const state = loadState()
    const idx = state.strategies.findIndex((s) => s.id === strategyId)
    if (idx === -1) fail(404, "STRATEGY_NOT_FOUND", "策略不存在。")
    const current = state.strategies[idx]
    if (current.version !== params.expectedVersion) {
      fail(409, "VERSION_CONFLICT", "策略版本已变更，请刷新后重试。")
    }
    const nextVersion = current.version + 1
    const nextRevisionId = `rev-${nextVersion}`
    state.strategies[idx] = {
      ...current,
      version: nextVersion,
      revisionId: nextRevisionId,
      thesis: params.thesis.trim(),
      lossScenario: params.lossScenario.trim(),
      status: "draft",
      updatedAt: new Date().toISOString(),
    }
    saveState(state)
    return wrap(
      { id: strategyId, revisionId: nextRevisionId, version: nextVersion, status: "draft" },
      "paper",
    )
  },

  async publishStrategy(
    strategyId: string,
    params: { expectedVersion: number; revisionId: string },
  ): Promise<ApiEnvelope<{ id: string; revisionId: string; version: number; status: "published" }>> {
    const state = loadState()
    const idx = state.strategies.findIndex((s) => s.id === strategyId)
    if (idx === -1) fail(404, "STRATEGY_NOT_FOUND", "策略不存在。")
    const current = state.strategies[idx]
    if (current.version !== params.expectedVersion) {
      fail(409, "VERSION_CONFLICT", "策略版本冲突，请刷新后重新发布。")
    }
    state.strategies[idx] = {
      ...current,
      status: "published",
      revisionId: params.revisionId,
      updatedAt: new Date().toISOString(),
    }
    saveState(state)
    return wrap(
      { id: strategyId, revisionId: params.revisionId, version: current.version, status: "published" },
      "paper",
    )
  },

  // Statements & testnet claim preview (F3)
  async listStatements(period?: string): Promise<ApiEnvelope<ApiListData<Statement>>> {
    const state = loadState()
    const items = period && period !== "all" ? state.statements.filter((s) => s.period === period) : state.statements
    return wrap({ items, nextCursor: null }, "testnet")
  },

  async getStatement(id: string): Promise<ApiEnvelope<Statement>> {
    const state = loadState()
    const found = state.statements.find((s) => s.id === id)
    if (!found) fail(404, "STATEMENT_NOT_FOUND", "账单不存在或无权查看。")
    return wrap(found, "testnet")
  },

  async disputeStatement(
    id: string,
    params: { expectedVersion: number; reason: string },
  ): Promise<ApiEnvelope<{ id: string; status: "disputed" }>> {
    const state = loadState()
    const idx = state.statements.findIndex((s) => s.id === id)
    if (idx === -1) fail(404, "STATEMENT_NOT_FOUND", "账单不存在。")
    const current = state.statements[idx]
    if (current.version !== params.expectedVersion) {
      fail(409, "VERSION_CONFLICT", "账单版本已更新，请刷新。")
    }
    if (!params.reason.trim()) {
      fail(400, "REASON_REQUIRED", "请填写异议原因。")
    }
    if (current.status === "confirmed") {
      fail(409, "ALREADY_CONFIRMED", "已确认付款的账单不能直接修改，请通过独立调整单核对。")
    }
    state.statements[idx] = {
      ...current,
      version: current.version + 1,
      status: "disputed",
      disputeReason: params.reason.trim(),
    }
    saveState(state)
    return wrap({ id, status: "disputed" }, "testnet")
  },

  async claimPreview(
    id: string,
    params: { expectedVersion: number },
  ): Promise<ApiEnvelope<ClaimPreview>> {
    const state = loadState()
    const found = state.statements.find((s) => s.id === id)
    if (!found) fail(404, "STATEMENT_NOT_FOUND", "账单不存在。")
    if (found.version !== params.expectedVersion) {
      fail(409, "VERSION_CONFLICT", "账单版本已更新，请刷新。")
    }
    if (found.status === "disputed") {
      fail(409, "STATEMENT_DISPUTED", "该账单存在未结争议，已冻结，不可领取。")
    }
    if (found.status !== "funded" && found.status !== "payable") {
      fail(409, "STATEMENT_NOT_CLAIMABLE", "该账单尚未到账或未进入可领取批次（预计返佣不可提现）。")
    }
    if (!found.batchId || !found.entitlementId) {
      fail(409, "BATCH_NOT_FUNDED", "该账单尚未注资发布至测试批次，不可领取。")
    }

    // Check TRON readonly wallet guards (never allow mainnet or mismatched address!)
    const scenario = getMockWalletScenario()
    if (scenario === "unbound") {
      fail(409, "WALLET_UNBOUND", "未绑定收款钱包，不可生成测试领取预览。")
    }
    if (scenario === "unavailable") {
      fail(503, "UPSTREAM_UNAVAILABLE", "无法校验 TRON 网络状态，暂不可领取。", true)
    }
    if (scenario === "wrong_chain") {
      fail(409, "WRONG_NETWORK", "当前钱包位于 TRON Mainnet；首期仅支持 TRON Nile 测试网，禁止主网交易签名。")
    }
    if (scenario === "address_mismatch") {
      fail(
        409,
        "ADDRESS_MISMATCH",
        `当前钱包地址与账单锁定收款地址 ${found.recipientAddress} 不符，不可领取。`,
      )
    }

    const amountUnits = String(Math.round(Number(found.payable) * 1_000_000))
    return wrap(
      {
        network: "tron-nile",
        contract: "TTestSettlementNileContract00000001",
        token: "tUSDT (Nile Test Token, 6 decimals)",
        batchId: found.batchId,
        entitlementId: found.entitlementId,
        recipient: found.recipientAddress || "TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf",
        amountUnits,
      },
      "testnet",
    )
  },
}
