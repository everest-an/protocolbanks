export type StrategySourceType = "github" | "manual" | "x" | "curated"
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
