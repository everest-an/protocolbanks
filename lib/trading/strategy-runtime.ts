import {
  priorChannel,
  trendSpread,
  type StrategyParams,
} from "@/lib/strategies/backtest"
import { clamp, fundingScore, momentumZ, type Signal } from "./strategies"
import { isCrossSectionalFamily, type CrossSectionalFamily } from "./cross-sectional-runtime"

export type RuntimeFamily =
  | "momentum"
  | "mean_reversion"
  | "funding_carry"
  | "trend"
  | "breakout"
  | CrossSectionalFamily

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
  if (isCrossSectionalFamily(family)) return null
  const z = momentumZ(closes, params.lookback)
  const markPx = closes[closes.length - 1] ?? 0
  const last = closes.length - 1

  if (family === "trend") {
    const spread = trendSpread(closes, last, params.lookback)
    if (spread === null || Math.abs(spread) < params.entry) return null
    return {
      coin,
      side: spread >= 0 ? "long" : "short",
      score: clamp(Math.abs(spread) / Math.max(params.entry, 1e-9), 0, 1),
      momentumZ: z,
      funding,
      volumeUsd: 0,
      markPx,
      reason: `trend spread ${(spread * 100).toFixed(2)}% (entry ${(params.entry * 100).toFixed(2)}%)`,
    }
  }

  if (family === "breakout") {
    const channel = priorChannel(closes, last, params.lookback)
    if (!channel) return null
    const close = closes[last]
    if (close > channel.high) {
      return {
        coin,
        side: "long",
        score: 1,
        momentumZ: z,
        funding,
        volumeUsd: 0,
        markPx,
        reason: `breakout above ${channel.high.toFixed(2)}`,
      }
    }
    if (close < channel.low) {
      return {
        coin,
        side: "short",
        score: 1,
        momentumZ: z,
        funding,
        volumeUsd: 0,
        markPx,
        reason: `breakout below ${channel.low.toFixed(2)}`,
      }
    }
    return null
  }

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
  if (isCrossSectionalFamily(family)) return false
  if (family === "funding_carry") return Math.abs(funding) < params.exit
  if (family === "trend") {
    const spread = trendSpread(closes, closes.length - 1, params.lookback)
    return spread === null || Math.abs(spread) < params.exit
  }
  if (family === "breakout") {
    const channel = priorChannel(closes, closes.length - 1, params.lookback)
    if (!channel) return false
    const close = closes[closes.length - 1]
    return close >= channel.low && close <= channel.high
  }
  const z = momentumZ(closes, params.lookback)
  if (family === "momentum") {
    const fw = params.fundingWeight ?? 0
    const score = (1 - fw) * clamp(z / 2, -1, 1) + fw * fundingScore(funding)
    return Math.abs(score) < params.exit
  }
  return Math.abs(z) < params.exit
}
