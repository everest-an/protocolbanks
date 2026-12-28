import type { StrategyParams } from "./backtest"

/**
 * Families supported by the paper competition and runtime. Manually created
 * and forked strategy definitions are constrained to the same three families so
 * a definition can never hold parameters the runtime would reject.
 */
export const DEFINITION_FAMILIES = ["momentum", "mean_reversion", "funding_carry"] as const
export type DefinitionFamily = (typeof DEFINITION_FAMILIES)[number]

export const DEFAULT_DEFINITION_PARAMS: Record<DefinitionFamily, StrategyParams> = {
  momentum: {
    lookback: 24,
    entry: 0.8,
    exit: 0.2,
    fundingWeight: 0,
    takeProfitPct: 0.03,
    stopLossPct: 0.02,
  },
  mean_reversion: {
    lookback: 24,
    entry: 1.5,
    exit: 0.3,
    takeProfitPct: 0.03,
    stopLossPct: 0.02,
  },
  funding_carry: {
    lookback: 24,
    entry: 0.00001,
    exit: 0.000005,
    takeProfitPct: 0.02,
    stopLossPct: 0.02,
  },
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value))
}

function finite(value: unknown, fallback: number): number {
  const number = Number(value)
  return Number.isFinite(number) ? number : fallback
}

export function isDefinitionFamily(value: unknown): value is DefinitionFamily {
  return typeof value === "string" && (DEFINITION_FAMILIES as readonly string[]).includes(value)
}

/**
 * Validate and clamp a raw parameter object for one of the supported families.
 * Mirrors the bounds used by parseCompetitionProposal so the definition, the
 * competition seat and the paper runtime all agree on parameter validity.
 */
export function normalizeStrategyParams(family: string, raw: unknown): StrategyParams | null {
  if (!isDefinitionFamily(family)) return null
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null
  const input = raw as Record<string, unknown>

  const lookback = Math.round(clamp(finite(input.lookback, 24), 6, 96))
  const takeProfitPct = clamp(finite(input.takeProfitPct, 0.03), 0.01, 0.05)
  const stopLossPct = clamp(finite(input.stopLossPct, 0.02), 0.01, 0.03)

  if (family === "funding_carry") {
    const entry = clamp(finite(input.entry, 0.00001), 0.000005, 0.00005)
    return {
      lookback,
      entry,
      exit: entry * 0.5,
      takeProfitPct,
      stopLossPct,
    }
  }

  if (family === "mean_reversion") {
    const entry = clamp(finite(input.entry, 1.5), 0.8, 2.5)
    const exit = clamp(finite(input.exit, 0.3), 0.1, 0.5)
    return {
      lookback,
      entry,
      exit,
      takeProfitPct,
      stopLossPct,
    }
  }

  const entry = clamp(finite(input.entry, 0.8), 0.3, 1.5)
  const exit = clamp(finite(input.exit, 0.2), 0.1, 0.5)
  const fundingWeight = clamp(finite(input.fundingWeight, 0), 0, 0.6)
  return {
    lookback,
    entry,
    exit,
    fundingWeight,
    takeProfitPct,
    stopLossPct,
  }
}
