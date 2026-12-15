import {
  estimatePerformanceFee,
  strategyFeePolicy,
} from "../strategies/strategy-fees"

describe("strategy performance fee", () => {
  test("platform and owner wallets are exempt", () => {
    expect(strategyFeePolicy("platform").exempt).toBe(true)
    expect(strategyFeePolicy("0xbf0d7119f553eb5f85c9806f0849f9c86a9b768c").exempt).toBe(true)
    expect(
      strategyFeePolicy("0xBF0D7119F553EB5F85C9806F0849F9C86A9B768C").performanceFeePct,
    ).toBe(0)
  })

  test("external wallets pay the default 20% of positive net profit", () => {
    const policy = strategyFeePolicy("0x1111111111111111111111111111111111111111")
    expect(policy.exempt).toBe(false)
    expect(policy.performanceFeePct).toBe(20)
    expect(estimatePerformanceFee(100, policy)).toBe(20)
    expect(estimatePerformanceFee(-50, policy)).toBe(0)
  })

  test("env can change the fee and exempt wallets", () => {
    const previousPct = process.env.STRATEGY_PERFORMANCE_FEE_PCT
    const previousExempt = process.env.STRATEGY_FEE_EXEMPT_WALLETS
    process.env.STRATEGY_PERFORMANCE_FEE_PCT = "25"
    process.env.STRATEGY_FEE_EXEMPT_WALLETS = "0x2222222222222222222222222222222222222222"
    try {
      const external = strategyFeePolicy("0x1111111111111111111111111111111111111111")
      expect(external.performanceFeePct).toBe(25)
      expect(strategyFeePolicy("0x2222222222222222222222222222222222222222").exempt).toBe(true)
    } finally {
      if (previousPct === undefined) delete process.env.STRATEGY_PERFORMANCE_FEE_PCT
      else process.env.STRATEGY_PERFORMANCE_FEE_PCT = previousPct
      if (previousExempt === undefined) delete process.env.STRATEGY_FEE_EXEMPT_WALLETS
      else process.env.STRATEGY_FEE_EXEMPT_WALLETS = previousExempt
    }
  })
})
