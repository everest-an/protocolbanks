/**
 * Capacity curve: run the same strategy at several real capital sizes with a
 * linear market-impact model (bps per 1% of hourly bar volume). Returns decay
 * as size grows; `capacityUsd` is the largest tested size that still passes
 * the walk-forward gate (return > 0, Sharpe > 0.5, max drawdown <= 15%).
 */
import {
  aggregateResults,
  backtestBars,
  type AggregateMetrics,
  type StrategyFamily,
  type StrategyParams,
} from "./backtest"
import type { MarketSeries } from "./market-data"

export const DEFAULT_CAPACITY_SIZES_USD = [10_000, 100_000, 1_000_000, 10_000_000]
export const DEFAULT_IMPACT_BPS_PER_PCT_VOLUME = 10

export interface CapacityPoint {
  sizeUsd: number
  returnPct: number
  sharpe: number
  maxDrawdownPct: number
  trades: number
  feesUsd: number
}

export interface CapacityReport {
  family: StrategyFamily
  sizesUsd: number[]
  impactBpsPerPctVolume: number
  points: CapacityPoint[]
  capacityUsd: number | null
}

export function capacityCurve(input: {
  family: StrategyFamily
  params: StrategyParams
  market: MarketSeries[]
  sizesUsd?: number[]
  impactBpsPerPctVolume?: number
}): CapacityReport {
  const sizes = input.sizesUsd && input.sizesUsd.length ? input.sizesUsd : DEFAULT_CAPACITY_SIZES_USD
  const impact = input.impactBpsPerPctVolume ?? DEFAULT_IMPACT_BPS_PER_PCT_VOLUME
  const points = sizes.map((sizeUsd): CapacityPoint => {
    const aggregate: AggregateMetrics = aggregateResults(
      input.market.map((coin) =>
        backtestBars(coin.bars, input.family, input.params, {
          initialEquityUsd: sizeUsd,
          impactBpsPerPctVolume: impact,
        }),
      ),
    )
    return {
      sizeUsd,
      returnPct: aggregate.returnPct,
      sharpe: aggregate.sharpe,
      maxDrawdownPct: aggregate.maxDrawdownPct,
      trades: aggregate.trades,
      feesUsd: aggregate.feesUsd,
    }
  })
  const passing = points.filter(
    (point) => point.returnPct > 0 && point.sharpe > 0.5 && point.maxDrawdownPct <= 15,
  )
  return {
    family: input.family,
    sizesUsd: sizes,
    impactBpsPerPctVolume: impact,
    points,
    capacityUsd: passing.length ? Math.max(...passing.map((point) => point.sizeUsd)) : null,
  }
}
