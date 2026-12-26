import { prisma } from "@/lib/prisma"

export interface RegimeConfig {
  trendThresholdPct: number
  volThresholdPct: number
  dispersionThresholdPct: number
}

export const DEFAULT_REGIME_CONFIG: RegimeConfig = {
  trendThresholdPct: 5,
  volThresholdPct: 45,
  dispersionThresholdPct: 5,
}

export type TrendRegime = "trend_up" | "trend_down" | "chop"
export type VolatilityRegime = "high_vol" | "low_vol"
export type DispersionRegime = "high_dispersion" | "low_dispersion"

export interface FoldRegime {
  trend: TrendRegime
  volatility: VolatilityRegime
  dispersion: DispersionRegime
  labels: string[]
}

export interface RegimeBucket {
  folds: number
  avgReturnPct: number
  winRate: number
}

export type RegimeMatrix = Record<string, RegimeBucket>

export interface WindowMetrics {
  trendPct: number
  volPct: number
  dispersionPct: number
}

export type RegimeMarket = Array<{
  coin: string
  bars: Array<{ t: number; c: number }>
}>

function round(value: number, digits = 2): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function stdev(values: number[]): number {
  if (values.length < 2) return 0
  const mean = values.reduce((a, b) => a + b, 0) / values.length
  return Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length)
}

function returns(values: number[]): number[] {
  const result: number[] = []
  for (let index = 1; index < values.length; index += 1) {
    if (values[index - 1] > 0) result.push(values[index] / values[index - 1] - 1)
  }
  return result
}

export function windowMetrics(
  market: RegimeMarket,
  start: number,
  end: number,
  interval: "1h" | "2h",
): WindowMetrics {
  const windows = market.map((coin) => ({
    coin: coin.coin,
    bars: coin.bars.filter((bar) => bar.t >= start && bar.t < end),
  }))
  const primary = windows[0]?.bars ?? []
  const closes = primary.map((bar) => bar.c)
  const trendPct = closes.length > 1 ? (closes[closes.length - 1] / closes[0] - 1) * 100 : 0
  const barReturns = returns(closes)
  const barsPerYear = interval === "1h" ? 365 * 24 : 365 * 12
  const volPct = stdev(barReturns) * Math.sqrt(barsPerYear) * 100
  const coinReturns = windows
    .filter((coin) => coin.bars.length > 1)
    .map((coin) => (coin.bars[coin.bars.length - 1].c / coin.bars[0].c - 1) * 100)
  const dispersionPct = stdev(coinReturns)

  return { trendPct, volPct, dispersionPct }
}

function classifyMetrics(metrics: WindowMetrics, config: RegimeConfig): FoldRegime {
  const { trendPct, volPct, dispersionPct } = metrics
  const trend: TrendRegime =
    trendPct >= config.trendThresholdPct
      ? "trend_up"
      : trendPct <= -config.trendThresholdPct
        ? "trend_down"
        : "chop"
  const volatility: VolatilityRegime =
    volPct >= config.volThresholdPct ? "high_vol" : "low_vol"
  const dispersion: DispersionRegime =
    dispersionPct >= config.dispersionThresholdPct ? "high_dispersion" : "low_dispersion"

  return {
    trend,
    volatility,
    dispersion,
    labels: [trend, volatility, dispersion],
  }
}

export function classifyWindow(
  market: RegimeMarket,
  start: number,
  end: number,
  config: RegimeConfig,
  interval: "1h" | "2h",
): FoldRegime {
  return classifyMetrics(windowMetrics(market, start, end, interval), config)
}

export const DEFAULT_REGIME_LABEL_DAYS = 30
export const DEFAULT_REGIME_LAG_BARS = 1

/**
 * Lagged regime label for the window [start, end): the regime is measured on
 * the 30 days ending `lagBars` before `start`, so the label only uses data
 * available at decision time (a live filter can consume it without lookahead).
 * Returns null when the market has too little history before `start`.
 */
export function classifyWindowLagged(
  market: RegimeMarket,
  start: number,
  end: number,
  config: RegimeConfig,
  interval: "1h" | "2h",
  options: { labelDays?: number; lagBars?: number } = {},
): FoldRegime | null {
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null
  const barMs = interval === "1h" ? 3_600_000 : 7_200_000
  const labelDays = options.labelDays ?? DEFAULT_REGIME_LABEL_DAYS
  if (!Number.isFinite(labelDays) || labelDays <= 0) return null
  const lagBars = Math.max(0, Math.floor(options.lagBars ?? DEFAULT_REGIME_LAG_BARS))
  const labelEnd = start - lagBars * barMs
  const labelStart = labelEnd - labelDays * 24 * 3_600_000
  const primaryBars = (market[0]?.bars ?? []).filter(
    (bar) => bar.t >= labelStart && bar.t < labelEnd,
  )
  const barsPerDay = interval === "1h" ? 24 : 12
  const requiredBars = Math.max(2, Math.floor(labelDays * barsPerDay * 0.5))
  if (primaryBars.length < requiredBars) return null
  return classifyMetrics(windowMetrics(market, labelStart, labelEnd, interval), config)
}

function dimensionOf(label: string): string {
  if (label === "chop" || label.startsWith("trend_")) return "trend"
  if (label.endsWith("_vol")) return "volatility"
  return "dispersion"
}

export function aggregateRegimes(
  folds: Array<{ regime: FoldRegime; returnPct: number }>,
): RegimeMatrix {
  const groups = new Map<string, number[]>()
  for (const fold of folds) {
    for (const label of fold.regime.labels) {
      const key = `${dimensionOf(label)}:${label}`
      const list = groups.get(key) ?? []
      list.push(fold.returnPct)
      groups.set(key, list)
    }
  }

  const matrix: RegimeMatrix = {}
  for (const [key, values] of groups) {
    matrix[key] = {
      folds: values.length,
      avgReturnPct: round(values.reduce((a, b) => a + b, 0) / values.length),
      winRate: round((values.filter((value) => value > 0).length / values.length) * 100, 1),
    }
  }
  return matrix
}

export async function loadRegimeConfig(): Promise<RegimeConfig> {
  const row = await prisma.strategyRegimeConfig.findUnique({ where: { id: "global" } })
  if (!row) return DEFAULT_REGIME_CONFIG
  return {
    trendThresholdPct: row.trend_threshold_pct,
    volThresholdPct: row.vol_threshold_pct,
    dispersionThresholdPct: row.dispersion_threshold_pct,
  }
}

export async function saveRegimeConfig(input: Partial<RegimeConfig>): Promise<RegimeConfig> {
  const current = await loadRegimeConfig()
  const next: RegimeConfig = {
    trendThresholdPct: Math.min(
      50,
      Math.max(0.5, input.trendThresholdPct ?? current.trendThresholdPct),
    ),
    volThresholdPct: Math.min(
      300,
      Math.max(5, input.volThresholdPct ?? current.volThresholdPct),
    ),
    dispersionThresholdPct: Math.min(
      50,
      Math.max(0.1, input.dispersionThresholdPct ?? current.dispersionThresholdPct),
    ),
  }

  await prisma.strategyRegimeConfig.upsert({
    where: { id: "global" },
    create: {
      id: "global",
      trend_threshold_pct: next.trendThresholdPct,
      vol_threshold_pct: next.volThresholdPct,
      dispersion_threshold_pct: next.dispersionThresholdPct,
    },
    update: {
      trend_threshold_pct: next.trendThresholdPct,
      vol_threshold_pct: next.volThresholdPct,
      dispersion_threshold_pct: next.dispersionThresholdPct,
    },
  })
  return next
}
