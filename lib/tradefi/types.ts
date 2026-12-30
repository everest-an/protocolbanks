/**
 * Protocol Banks TradeFi v1 API Contract Types
 * Strictly aligned with docs/tradefi/API.md and docs/tradefi/SETTLEMENT.md
 */

export type TradefiMode = "paper" | "readonly" | "testnet"

export interface ApiEnvelope<T> {
  data: T
  requestId: string
  asOf: string
  mode: TradefiMode
}

export interface ApiListData<T> {
  items: T[]
  nextCursor: string | null
}

export interface ApiErrorPayload {
  error: {
    code: string
    message: string
    retryable: boolean
  }
  requestId: string
}

export type StrategyKind = "rules" | "leader"
export type StrategyRisk = "low" | "medium" | "high"
export type StrategySource = "backtest" | "paper" | "testnet"
export type StrategyWindow = "7d" | "30d" | "90d"
export type StrategySort = "drawdown" | "age" | "netReturn"

export interface Strategy {
  id: string
  name: string
  kind: StrategyKind
  leaderId: string | null
  revisionId: string | null
  risk: StrategyRisk | null
  source: StrategySource | null
  startedAt: string | null
  days: number | null
  netReturnBps: number | null
  maxDrawdownBps: number | null
  updatedAt: string | null
  /** Optional explanation when metric is null (per API.md: 无数据返回 null 和 reason) */
  reason?: string | null
  /** Display helpers (kept non-authoritative) */
  leaderName?: string | null
  leaderVerified?: boolean | null
  riskSummary?: string | null
  status?: "draft" | "published" | null
  version?: number | null
}

export interface StrategyCurvePoint {
  at: string
  netIndex: number
  benchmarkIndex: number
}

export interface StrategyDetail extends Strategy {
  thesis: string | null
  lossScenario: string | null
  feeBps: number | null
  curve: StrategyCurvePoint[] | null
  capacityRemaining: string | null
  version?: number | null
  status?: "draft" | "published" | null
}

export interface Leader {
  id: string
  displayName: string | null
  verified?: boolean | null
  strategies?: Strategy[] | null
  /** Distinguishes observed public addresses from authorized leaders */
  watchOnlyNote?: string | null
}

export interface PortfolioPosition {
  followId: string
  symbol: "BTC/USDT"
  qty: string // 8 decimal string
  mark: string // 6 decimal string
}

export interface Portfolio {
  currency: "USDT"
  cash: string
  reservedCash: string
  availableCash: string
  equity: string
  netPnl: string
  dayPnl: string
  positions: PortfolioPosition[]
  fees: string
}

export interface TronWalletReadonly {
  address: string
  network: "tron-nile" | "tron-mainnet" | "tron-shasta" | string
  token: "USDT" | "tUSDT" | string
  balance: string
  blockHeight: number
  asOf: string
}

export interface FollowConfig {
  revisionId: string
  budget: string // 6 decimal USDT string
  symbol: "BTC/USDT"
  maxOrder: string // 6 decimal USDT string
  maxPosition: string // 6 decimal USDT string
  maxSlippageBps: number
  lossLimitBps: number
  entry: "next_signal"
}

export interface FollowPreview {
  previewId: string
  expiresAt: string
  config: FollowConfig
  termsVersion: string
  feeBps: number
  estimatedMaxOrderFee: string
}

export type FollowStatus = "active" | "paused" | "stopping" | "stopped"

export interface Follow {
  id: string
  version: number
  config: FollowConfig
  status: FollowStatus
  createdAt: string
  residualQty: string // 8 decimal BTC string
  strategyId?: string
  strategyName?: string
}

export type OrderStatus =
  | "pending"
  | "open"
  | "partial"
  | "filled"
  | "cancelled"
  | "rejected"
  | "unknown"

export interface TradeOrder {
  id: string
  signalId: string
  followId: string
  side: "buy" | "sell"
  qty: string // 8 decimal BTC string
  filledQty: string // 8 decimal BTC string
  status: OrderStatus
  price?: string
  at?: string
}

export interface TradeFill {
  id: string
  orderId: string
  followId?: string
  qty: string // 8 decimal BTC string
  price: string // 6 decimal USDT string
  serviceFee: string // 6 decimal USDT string
  venueFee: string // 6 decimal USDT string
  at: string
}

export interface LedgerEntry {
  id: string
  fillId: string | null
  followId?: string
  asset: "USDT" | "BTC"
  delta: string
  type: string
  at: string
}

export interface FollowDetail extends Follow {
  openOrders: TradeOrder[]
  positionQty: string // 8 decimal BTC string
  netPnl: string // 6 decimal USDT string
  fees: string // 6 decimal USDT string
  lastSignalAt: string | null
  skipReason: string | null
  authorReturnBps: number | null
  followerReturnBps: number | null
}

export type FollowActionType = "pause" | "resume" | "stop"
export type FollowExitMode = "keep" | "close"

export interface FollowActionRequest {
  expectedVersion: number
  action: FollowActionType
  exit?: FollowExitMode
}

export type StatementRole = "author" | "channel"
export type StatementStatus =
  | "pending"
  | "review"
  | "payable"
  | "funded"
  | "confirmed"
  | "disputed"

export interface Statement {
  id: string
  version: number
  period: string // YYYY-MM
  role: StatementRole
  currency: "USDT"
  gross: string
  adjustments: string
  costs: string
  eligible: string
  shareBps: number
  payable: string
  status: StatementStatus
  batchId: string | null
  entitlementId: string | null
  txId: string | null
  /** Attribution metadata for reconciliation transparency */
  channelAttributed?: boolean
  disputeReason?: string | null
  recipientAddress?: string
  platformRetained?: string
}

export interface ClaimPreview {
  network: string
  contract: string
  token: string
  batchId: string
  entitlementId: string
  recipient: string
  amountUnits: string
}

export type TradefiTelemetryEventType =
  | "share_open"
  | "detail_view"
  | "paper_follow"
  | "first_signal"
  | "report_view"
  | "pause"
  | "stop"

export interface TradefiTelemetryEvent {
  eventId: string
  type: TradefiTelemetryEventType
  visitorId: string
  source: string
  strategyVersion: string
  occurredAtUtc: string
}
