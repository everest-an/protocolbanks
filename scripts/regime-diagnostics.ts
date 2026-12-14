import { loadGateValidationMarket } from "../lib/strategies/market-data"
import { windowMetrics } from "../lib/strategies/regimes"

const DAY_MS = 86_400_000
const TEST_DAYS = 30
const STEP_DAYS = 30

function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b)
  if (sorted.length === 0) return 0
  const index = Math.min(sorted.length - 1, Math.max(0, Math.round((p / 100) * (sorted.length - 1))))
  return sorted[index]
}

async function report(
  days: number,
  interval: "1h" | "2h",
  warmupDays: number,
  trainDays: number,
) {
  const market = await loadGateValidationMarket(days, interval)
  const start = market[0].bars[0].t
  const end = market[0].bars[market[0].bars.length - 1].t
  const rows: Array<{ testStart: string; trend: number; vol: number; dispersion: number }> = []

  for (
    let offset = warmupDays * DAY_MS;
    offset + (trainDays + TEST_DAYS) * DAY_MS <= days * DAY_MS;
    offset += STEP_DAYS * DAY_MS
  ) {
    const trainEnd = start + offset + trainDays * DAY_MS
    const testEnd = Math.min(trainEnd + TEST_DAYS * DAY_MS, end)
    if (testEnd <= trainEnd) break
    const metrics = windowMetrics(market, trainEnd, testEnd, interval)
    rows.push({
      testStart: new Date(trainEnd).toISOString().slice(0, 10),
      trend: metrics.trendPct,
      vol: metrics.volPct,
      dispersion: metrics.dispersionPct,
    })
  }

  console.log(`\n${interval} ${days}d (${rows.length} folds)`)
  for (const row of rows) {
    console.log(
      `${row.testStart} trend ${row.trend.toFixed(1)}% vol ${row.vol.toFixed(0)}% disp ${row.dispersion.toFixed(1)}%`,
    )
  }
  for (const key of ["trend", "vol", "dispersion"] as const) {
    const values = rows.map((row) => row[key])
    console.log(
      `${key}: min ${Math.min(...values).toFixed(1)} p25 ${percentile(values, 25).toFixed(1)} median ${percentile(values, 50).toFixed(1)} p75 ${percentile(values, 75).toFixed(1)} max ${Math.max(...values).toFixed(1)}`,
    )
  }
}

async function main() {
  await report(730, "2h", 180, 90)
  await report(400, "1h", 60, 60)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
