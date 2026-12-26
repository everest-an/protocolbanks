import type { StrategyParams } from "@/lib/strategies/backtest"
import {
  RUNTIME_COINS,
  type RuntimeFamily,
  type RuntimeStrategy,
} from "./strategy-runtime"

export interface DeploymentRecord {
  id: string
  family: string
  params: unknown
  candidateName?: string | null
  stage?: string | null
}

export const RUNTIME_FAMILIES: RuntimeFamily[] = [
  "momentum",
  "mean_reversion",
  "funding_carry",
  "trend",
  "breakout",
  "cross_sectional_momentum",
  "cross_sectional_mean_reversion",
]

function number(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback
}

export function toRuntimeStrategy(row: DeploymentRecord): RuntimeStrategy | null {
  if (!RUNTIME_FAMILIES.includes(row.family as RuntimeFamily)) return null
  const raw = (row.params ?? {}) as Record<string, unknown>
  const isCrossSectional =
    row.family === "cross_sectional_momentum" || row.family === "cross_sectional_mean_reversion"
  const params: StrategyParams = {
    lookback: Math.max(5, Math.min(240, Math.round(number(raw.lookback, 24)))),
    entry: Math.max(0.000001, number(raw.entry, 0.5)),
    exit: Math.max(0.000001, number(raw.exit, 0.2)),
    fundingWeight:
      typeof raw.fundingWeight === "number" ? Math.max(0, Math.min(1, raw.fundingWeight)) : undefined,
    takeProfitPct: Math.max(0.005, Math.min(0.5, number(raw.takeProfitPct, 0.03))),
    stopLossPct: Math.max(0.005, Math.min(0.3, number(raw.stopLossPct, 0.02))),
    ...(isCrossSectional
      ? {
          rebalanceBars: Math.max(1, Math.min(240, Math.round(number(raw.rebalanceBars, 12)))),
          topN: Math.max(1, Math.min(5, Math.round(number(raw.topN, 1)))),
          crossSectionalMode:
            row.family === "cross_sectional_mean_reversion" ||
            raw.crossSectionalMode === "mean_reversion"
              ? ("mean_reversion" as const)
              : ("momentum" as const),
        }
      : {}),
  }

  const paramsLabel = typeof raw.label === "string" ? raw.label : row.family
  const name = row.candidateName || "Strategy"
  return {
    deploymentId: row.id,
    family: row.family as RuntimeFamily,
    params,
    label: `${name} · ${paramsLabel} · ${row.stage === "live" ? "live pilot" : "paper"}`,
    coins: RUNTIME_COINS,
  }
}
