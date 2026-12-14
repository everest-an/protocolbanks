import { loadMarketSeries } from "../lib/strategies/market-data"

const DAYS = 180
const COINS = ["BTC", "ETH", "SOL"] as const

function correlation(x: number[], y: number[]): number {
  if (x.length !== y.length || x.length < 3) return 0
  const meanX = x.reduce((a, b) => a + b, 0) / x.length
  const meanY = y.reduce((a, b) => a + b, 0) / y.length
  let cov = 0
  let varX = 0
  let varY = 0
  for (let index = 0; index < x.length; index += 1) {
    const dx = x[index] - meanX
    const dy = y[index] - meanY
    cov += dx * dy
    varX += dx * dx
    varY += dy * dy
  }
  return varX > 0 && varY > 0 ? cov / Math.sqrt(varX * varY) : 0
}

function round(value: number, digits = 4): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

async function main() {
  const closes = new Map<string, number[]>()
  let times: number[] | null = null
  for (const coin of COINS) {
    const series = await loadMarketSeries(coin, DAYS)
    if (times && (times.length !== series.bars.length || times.some((t, i) => t !== series.bars[i].t))) {
      throw new Error(`${coin}: bars are not aligned`)
    }
    times = series.bars.map((bar) => bar.t)
    closes.set(coin, series.bars.map((bar) => bar.c))
  }

  const btc = closes.get("BTC")!

  const rows = []
  for (const lag of [1, 2, 4, 8, 12, 24]) {
    for (const horizon of [1, 4]) {
      for (const follower of ["ETH", "SOL"] as const) {
        const signal: number[] = []
        const forward: number[] = []
        for (let index = lag; index + horizon < btc.length; index += 1) {
          signal.push(Math.log(btc[index] / btc[index - lag]))
          forward.push(
            Math.log(closes.get(follower)![index + horizon] / closes.get(follower)![index]),
          )
        }
        const ic = correlation(signal, forward)
        let hits = 0
        let signedSum = 0
        for (let index = 0; index < signal.length; index += 1) {
          const side = Math.sign(signal[index])
          if (side === 0) continue
          const pnl = side * forward[index]
          signedSum += pnl
          if (pnl > 0) hits += 1
        }
        const active = signal.filter((value) => value !== 0).length
        rows.push({
          lagHours: lag,
          horizonHours: horizon,
          follower,
          observations: signal.length,
          ic: round(ic),
          hitRate: active ? round((hits / active) * 100, 2) : 0,
          avgSignedForwardBps: active ? round((signedSum / active) * 10_000, 3) : 0,
        })
      }
    }
  }

  console.log(
    JSON.stringify(
      {
        venue: "hyperliquid",
        resolution: "1h",
        days: DAYS,
        note: "Overlapping forward windows; IC significance is overstated for horizon > 1.",
        rows,
      },
      null,
      2,
    ),
  )
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
