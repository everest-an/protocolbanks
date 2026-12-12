import type { StrategyParams } from "@/lib/strategies/backtest"
import { clamp, fundingScore, momentumZ, type Signal } from "./strategies"

export type RuntimeFamily = "momentum" | "mean_reversion" | "funding_carry"

export interface RuntimeStrategy {
  deploymentId: string | null
  family: RuntimeFamily
  params: StrategyParams
  label: string
  coins: string[]
}

export const RUNTIME_COINS = ["BTC", "ETH", "SOL"]

/**
 * Evaluate a deployed strategy variant on the same bars the tournament used.
 * Returns null when the entry threshold is not met. The position side is
 * encoded in `side`; `score` is always positive for sorting.
 */
export function evaluateRuntimeSignal(
  coin: string,
  closes: number[],
  funding: number,
  strategy: RuntimeStrategy,
): Signal | null {
  const { family, params } = strategy
  const z = momentumZ(closes, params.lookback)
  const markPx = closes[closes.length - 1] ?? 0

  if (family === "momentum") {
    const fw = params.fundingWeight ?? 0
    const score = (1 - fw) * clamp(z / 2, -1, 1) + fw * fundingScore(funding)
    if (Math.abs(score) < params.entry) return null
    return {
      coin,
      side: score >= 0 ? "long" : "short",
      score: Math.abs(score),
      momentumZ: z,
      funding,
      volumeUsd: 0,
      markPx,
      reason: `momentum z=${z.toFixed(2)} · funding ${(funding * 100).toFixed(3)}%/h`,
    }
  }

  if (family === "mean_reversion") {
    if (Math.abs(z) < params.entry) return null
    return {
      coin,
      side: z <= 0 ? "long" : "short",
      score: clamp(Math.abs(z) / 3, 0, 1),
      momentumZ: z,
      funding,
      volumeUsd: 0,
      markPx,
      reason: `mean reversion z=${z.toFixed(2)} (entry ${params.entry})`,
    }
  }

  if (Math.abs(funding) < params.entry) return null
  return {
    coin,
    side: funding >= 0 ? "short" : "long",
    score: clamp(Math.abs(funding) / params.entry, 0, 1),
    momentumZ: z,
    funding,
    volumeUsd: 0,
    markPx,
    reason: `funding ${(funding * 100).toFixed(3)}%/h (entry ${(params.entry * 100).toFixed(3)}%)`,
  }
}

/** Exit when the signal that opened the position has faded. */
export function shouldExitRuntime(
  closes: number[],
  funding: number,
  strategy: RuntimeStrategy,
): boolean {
  const { family, params } = strategy
  if (family === "funding_carry") return Math.abs(funding) < params.exit
  const z = momentumZ(closes, params.lookback)
  if (family === "momentum") {
    const fw = params.fundingWeight ?? 0
    const score = (1 - fw) * clamp(z / 2, -1, 1) + fw * fundingScore(funding)
    return Math.abs(score) < params.exit
  }
  return Math.abs(z) < params.exit
}
