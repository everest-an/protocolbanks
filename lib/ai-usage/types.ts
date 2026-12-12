export interface AiSpendTotals {
  costUsd: number
  requests: number
  inputTokens: number
  cachedInputTokens: number
  outputTokens: number
  totalTokens: number
}

export interface AiSpendDailyPoint {
  date: string
  costUsd: number
  requests: number
  tokens: number
}

export interface AiSpendBreakdownRow {
  key: string
  label: string
  costUsd: number
  requests: number
  tokens: number
  share: number
}

export interface AiSpendSummary {
  generatedAt: string
  days: number
  totals: AiSpendTotals
  daily: AiSpendDailyPoint[]
  models: AiSpendBreakdownRow[]
  agents: AiSpendBreakdownRow[]
  customers: AiSpendBreakdownRow[]
  workflows: AiSpendBreakdownRow[]
}

export interface AiUsageRecordInput {
  provider: string
  model: string
  inputTokens?: number
  cachedInputTokens?: number
  outputTokens?: number
  costUsd?: number
  occurredAt?: string
  agentId?: string
  customer?: string
  workflow?: string
  idempotencyKey?: string
  metadata?: Record<string, unknown>
}
