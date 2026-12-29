import { buildPerformanceSeries } from "@/lib/strategies/performance"
import { mapRecentTrades } from "@/lib/strategies/profile"

const NOW = new Date("2026-12-28T00:00:00.000Z")

function trade(pnl: number, openedAt: string, closedAt: string, fees = 0) {
  return { pnl, fees, openedAt, closedAt }
}

describe("performance series", () => {
  it("returns snapshot points within the window and downsamples to maxPoints", () => {
    const equity = Array.from({ length: 40 }, (_, index) => ({
      t: new Date(NOW.getTime() - (39 - index) * 86_400_000).toISOString(),
      v: 500 + index * 2,
    }))
    const series = buildPerformanceSeries({
      trades: [
        trade(10, "2026-12-20T00:00:00Z", "2026-12-21T00:00:00Z"),
        trade(-4, "2026-11-01T00:00:00Z", "2026-11-02T00:00:00Z"),
      ],
      equity,
      startingEquity: 500,
      window: "7d",
      now: NOW,
      maxPoints: 10,
    })
    expect(series.source).toBe("snapshot")
    expect(series.window).toBe("7d")
    expect(series.points.length).toBeLessThanOrEqual(10)
    expect(series.points.length).toBeGreaterThanOrEqual(2)
    expect(series.points[0].t).toBe(series.windowStart)
    expect(series.points[series.points.length - 1].t).toBe(equity[equity.length - 1].t)
    expect(series.endingEquity).toBe(578)
    expect(series.minEquity).toBeLessThan(series.maxEquity)
    // Only the trade inside 7d contributes to monthlyPnl for this window.
    expect(series.monthlyPnl).toEqual([{ month: "2026-12", pnl: 10, trades: 1 }])
  })

  it("uses the realized-trade curve when no snapshots exist and aggregates monthly PnL", () => {
    const series = buildPerformanceSeries({
      trades: [
        trade(50, "2026-10-01T00:00:00Z", "2026-10-02T00:00:00Z", 1),
        trade(-20, "2026-11-01T00:00:00Z", "2026-11-02T00:00:00Z", 1),
        trade(10, "2026-12-01T00:00:00Z", "2026-12-02T00:00:00Z", 1),
      ],
      startingEquity: 100,
      window: "all",
      now: NOW,
    })
    expect(series.source).toBe("realized_trades")
    expect(series.points.length).toBe(4)
    expect(series.startingEquity).toBe(100)
    expect(series.endingEquity).toBe(140)
    expect(series.monthlyPnl).toEqual([
      { month: "2026-10", pnl: 50, trades: 1 },
      { month: "2026-11", pnl: -20, trades: 1 },
      { month: "2026-12", pnl: 10, trades: 1 },
    ])
  })

  it("returns an honest empty series when there is no equity data", () => {
    const series = buildPerformanceSeries({
      trades: [trade(5, "2026-12-20T00:00:00Z", "2026-12-21T00:00:00Z")],
      window: "30d",
      now: NOW,
    })
    expect(series.source).toBe("none")
    expect(series.points).toEqual([])
    expect(series.startingEquity).toBeNull()
    expect(series.endingEquity).toBeNull()
    expect(series.minEquity).toBeNull()
    expect(series.monthlyPnl).toEqual([{ month: "2026-12", pnl: 5, trades: 1 }])
  })
})

describe("public recent trade projection", () => {
  const base = {
    symbol: "BTC",
    side: "long",
    status: "closed",
    size: "0.01",
    entry_price: "90000.5",
    exit_price: 91000,
    pnl: "10.25",
    fees: "0.4",
    reason: "momentum z=1.6",
  }

  it("sorts newest first, caps rows and coerces numeric strings", () => {
    const rows = [
      { ...base, opened_at: "2026-12-20T00:00:00Z", closed_at: "2026-12-21T00:00:00Z" },
      { ...base, opened_at: "2026-12-27T00:00:00Z", closed_at: null, status: "open", pnl: null, exit_price: null },
      { ...base, opened_at: new Date("2026-12-25T00:00:00Z") },
    ]
    const mapped = mapRecentTrades(rows, 2)
    expect(mapped).toHaveLength(2)
    expect(mapped[0].openedAt).toBe("2026-12-27T00:00:00.000Z")
    expect(mapped[0].status).toBe("open")
    expect(mapped[0].pnl).toBeNull()
    expect(mapped[0].exitPrice).toBeNull()
    expect(mapped[1].openedAt).toBe("2026-12-25T00:00:00.000Z")
    const all = mapRecentTrades(rows)
    expect(all.map((row) => row.openedAt)).toEqual([
      "2026-12-27T00:00:00.000Z",
      "2026-12-25T00:00:00.000Z",
      "2026-12-20T00:00:00.000Z",
    ])
    expect(all[2].entryPrice).toBe(90000.5)
    expect(all[2].pnl).toBe(10.25)
    expect(all[2].fees).toBe(0.4)
    expect(all[2].size).toBe(0.01)
    expect(all[2].closedAt).toBe("2026-12-21T00:00:00.000Z")
  })

  it("never leaks extra fields such as ids or wallet addresses", () => {
    const mapped = mapRecentTrades([
      {
        ...base,
        opened_at: "2026-12-27T00:00:00Z",
        closed_at: null,
        id: "trade-secret",
        strategy_deployment_id: "dep-secret",
        wallet_address: "0xsecret",
      } as unknown as Parameters<typeof mapRecentTrades>[0][number],
    ])
    const serialized = JSON.stringify(mapped)
    expect(serialized).not.toContain("trade-secret")
    expect(serialized).not.toContain("dep-secret")
    expect(serialized).not.toContain("0xsecret")
    expect(mapped[0].reason).toBe("momentum z=1.6")
  })
})
