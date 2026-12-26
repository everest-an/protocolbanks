import { RUNTIME_FAMILIES, toRuntimeStrategy } from "../trading/deployment-runtime"

describe("toRuntimeStrategy", () => {
  it.each(RUNTIME_FAMILIES)("supports runtime family %s", (family) => {
    const strategy = toRuntimeStrategy({
      id: "deployment-1",
      family,
      params: { lookback: 24, entry: 0.6, exit: 0.2, takeProfitPct: 0.03, stopLossPct: 0.02 },
      stage: "live",
      candidateName: "Test Candidate",
    })
    expect(strategy).not.toBeNull()
    expect(strategy?.family).toBe(family)
    expect(strategy?.label).toContain("live pilot")
  })

  it.each(["indicator", "liquidation_fade", "momentum_filtered", "unknown"])(
    "rejects non-runtime family %s instead of silently falling back",
    (family) => {
      expect(
        toRuntimeStrategy({
          id: "deployment-2",
          family,
          params: { lookback: 24, entry: 0.6, exit: 0.2, takeProfitPct: 0.03, stopLossPct: 0.02 },
          stage: "live",
        }),
      ).toBeNull()
    },
  )

  it("maps cross-sectional families with their rotation parameters", () => {
    const momentum = toRuntimeStrategy({
      id: "deployment-3",
      family: "cross_sectional_momentum",
      params: { lookback: 18, takeProfitPct: 0.03, stopLossPct: 0.02, rebalanceBars: 8, topN: 1 },
      stage: "paper",
    })
    expect(momentum?.params).toMatchObject({
      lookback: 18,
      rebalanceBars: 8,
      topN: 1,
      crossSectionalMode: "momentum",
    })

    const reversion = toRuntimeStrategy({
      id: "deployment-4",
      family: "cross_sectional_mean_reversion",
      params: { lookback: 24, takeProfitPct: 0.03, stopLossPct: 0.02 },
      stage: "paper",
    })
    expect(reversion?.params).toMatchObject({
      rebalanceBars: 12,
      topN: 1,
      crossSectionalMode: "mean_reversion",
    })
  })
})
