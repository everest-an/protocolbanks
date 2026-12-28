export type StrategySourceType =
  | "github"
  | "manual"
  | "x"
  | "curated"
  | "trader"
  | "competition"
  | "definition"
export type StrategyType = "code" | "logic"
export type StrategyStatus =
  | "discovered"
  | "screened"
  | "paper"
  | "shadow"
  | "live"
  | "rejected"
  | "archived"

export interface StrategyCandidateView {
  id: string
  name: string
  summary: string | null
  sourceType: StrategySourceType
  sourceUrl: string
  license: string | null
  stars: number | null
  language: string | null
  strategyType: StrategyType
  status: StrategyStatus
  validationStatus: "unvalidated" | "provisional" | "validated" | "failed"
  validationSummary: Record<string, unknown> | null
  runtimeSupported: boolean
  tags: string[]
  discoveredAt: string
  lastSeenAt: string
}

export interface StrategyCounts {
  discovered: number
  screened: number
  paper: number
  shadow: number
  live: number
  rejected: number
  archived: number
}

export interface StrategyCatalog {
  counts: StrategyCounts
  candidates: StrategyCandidateView[]
}

export interface StrategySubmissionInput {
  url: string
  name?: string
  notes?: string
  strategyType?: StrategyType
}

export interface TournamentLeaderboardRow {
  id: string
  candidateName: string
  family: string
  paramsLabel: string
  returnPct: number
  buyHoldPct: number
  maxDrawdownPct: number
  sharpe: number
  trades: number
  winRate: number
  positiveWindows: number
  windowReturns: number[]
  passed: boolean
  score: number
}

export interface TournamentLeaderboard {
  runId: string | null
  generatedAt: string | null
  rows: TournamentLeaderboardRow[]
}

export interface StrategyDeploymentMetrics {
  trades: number
  closedTrades: number
  winRate: number
  realizedPnl: number
  equity: number
  returnPct: number
}

export interface StrategyDeploymentView {
  id: string
  candidateId: string
  candidateName: string
  family: string
  paramsLabel: string
  validationStatus: "unvalidated" | "provisional" | "validated" | "failed"
  stage: "paper" | "shadow" | "live"
  status: "active" | "paused" | "ended"
  budgetUsd: number
  startedAt: string
  endedAt: string | null
  metrics: StrategyDeploymentMetrics
  /** Set when the deployment runs a StrategyDefinition (paper only in P2). */
  definitionId: string | null
  definitionSlug: string | null
  definitionName: string | null
  definitionVersion: number | null
}
