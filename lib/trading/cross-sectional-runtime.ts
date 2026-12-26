/**
 * Cross-sectional runtime: rank coins by their lookback return and rotate into
 * long-top / short-bottom legs on a fixed rebalance clock. Mirrors
 * `backtestCrossSectional` so the validation family can run in paper/live.
 */
import type { StrategyParams } from "@/lib/strategies/backtest"

export type CrossSectionalFamily = "cross_sectional_momentum" | "cross_sectional_mean_reversion"

export const CROSS_SECTIONAL_BAR_MS = 3_600_000

export function isCrossSectionalFamily(family: string): family is CrossSectionalFamily {
  return family === "cross_sectional_momentum" || family === "cross_sectional_mean_reversion"
}

export interface CrossSectionalLeg {
  coin: string
  side: "long" | "short"
  score: number
  /** Signed lookback return of the coin (before any mean-reversion reversal). */
  rankValue: number
}

export function crossSectionalRankValue(closes: number[], lookback: number): number | null {
  const bars = Math.max(1, Math.round(lookback))
  if (!Array.isArray(closes) || closes.length < bars + 1) return null
  const last = closes[closes.length - 1]
  const base = closes[closes.length - 1 - bars]
  if (!Number.isFinite(last) || !(base > 0)) return null
  return last / base - 1
}

/**
 * Rank coins by lookback return (momentum) or the reverse (mean reversion),
 * returning interleaved legs: long the top coin, short the bottom coin, then
 * second-best / second-worst, up to `topN` pairs (clamped to `maxLegs`).
 */
export function rankCrossSectionalLegs(input: {
  closesByCoin: Record<string, number[]>
  params: Pick<StrategyParams, "lookback" | "topN" | "crossSectionalMode">
  maxLegs?: number
}): CrossSectionalLeg[] {
  const lookback = Math.max(2, Math.round(input.params.lookback ?? 24))
  const topN = Math.max(1, Math.round(input.params.topN ?? 1))
  const mode = input.params.crossSectionalMode ?? "momentum"
  const ranked = Object.entries(input.closesByCoin)
    .map(([coin, closes]) => ({ coin, value: crossSectionalRankValue(closes, lookback) }))
    .filter(
      (row): row is { coin: string; value: number } =>
        row.value !== null && Number.isFinite(row.value),
    )
  if (ranked.length < 2) return []
  ranked.sort((a, b) => b.value - a.value || a.coin.localeCompare(b.coin))
  if (mode === "mean_reversion") ranked.reverse()
  const pairs = Math.min(topN, Math.floor(ranked.length / 2))
  const legs: CrossSectionalLeg[] = []
  for (let leg = 0; leg < pairs; leg += 1) {
    const long = ranked[leg]
    const short = ranked[ranked.length - 1 - leg]
    legs.push({ coin: long.coin, side: "long", score: Math.abs(long.value), rankValue: long.value })
    legs.push({ coin: short.coin, side: "short", score: Math.abs(short.value), rankValue: short.value })
  }
  const maxLegs = input.maxLegs && input.maxLegs > 0 ? Math.floor(input.maxLegs) : legs.length
  return legs.slice(0, maxLegs)
}

export function shouldRebalanceCrossSectional(input: {
  rebalanceBars?: number
  positionOpenedAt: string[]
  now: number
}): boolean {
  if (input.positionOpenedAt.length === 0) return true
  const rebalanceBars = Math.max(1, Math.round(input.rebalanceBars ?? 12))
  const opened = input.positionOpenedAt
    .map((value) => Date.parse(value))
    .filter((value) => Number.isFinite(value))
  if (opened.length === 0) return true
  const oldest = Math.min(...opened)
  return input.now - oldest >= rebalanceBars * CROSS_SECTIONAL_BAR_MS
}
