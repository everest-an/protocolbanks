import { atrSeries, emaSeries, macdSeries, rsiSeries, volumeZSeries } from "@/lib/trading/indicators"

describe("technical indicators", () => {
  it("computes an EMA aligned with input", () => {
    const ema = emaSeries([1, 2, 3, 4, 5], 3)
    expect(ema).toHaveLength(5)
    expect(ema[0]).toBeNaN()
    expect(ema[1]).toBeNaN()
    expect(Number.isFinite(ema[2])).toBe(true)
    expect(ema[4]).toBeGreaterThan(ema[2])
  })

  it("returns RSI 100 for monotonic gains and 0 for monotonic losses", () => {
    const up = rsiSeries([1, 2, 3, 4, 5, 6, 7], 6)
    expect(up[up.length - 1]).toBe(100)
    const down = rsiSeries([7, 6, 5, 4, 3, 2, 1], 6)
    expect(down[down.length - 1]).toBe(0)
  })

  it("computes MACD and signal with finite tail values", () => {
    const closes = Array.from({ length: 80 }, (_, i) => 100 + Math.sin(i / 5) * 5 + i * 0.1)
    const { macd, signal, histogram } = macdSeries(closes, 12, 26, 9)
    expect(macd).toHaveLength(80)
    expect(Number.isFinite(macd[79])).toBe(true)
    expect(Number.isFinite(signal[79])).toBe(true)
    expect(Number.isFinite(histogram[79])).toBe(true)
  })

  it("computes ATR and volume z-score", () => {
    const n = 40
    const closes = Array.from({ length: n }, (_, i) => 100 + i)
    const highs = closes.map((c) => c + 2)
    const lows = closes.map((c) => c - 1)
    const atr = atrSeries(highs, lows, closes, 14)
    expect(atr[13]).toBeNaN()
    expect(atr[14]).toBeCloseTo(3)
    expect(atr[39]).toBeCloseTo(3)

    const volumes = Array.from({ length: 30 }, (_, i) => (i === 29 ? 1000 : 100))
    const vz = volumeZSeries(volumes, 20)
    expect(vz[29]).toBeGreaterThan(1)
  })
})
