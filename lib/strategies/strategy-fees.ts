const DEFAULT_PERFORMANCE_FEE_PCT = 20
const DEFAULT_OWNER_WALLETS = ["0xbf0d7119f553eb5f85c9806f0849f9c86a9b768c"]

export interface StrategyFeePolicy {
  /** Percentage of positive net profit retained by the platform. */
  performanceFeePct: number
  exempt: boolean
  reason: "platform" | "owner" | "external"
  basis: "net_profit"
}

function exemptWallets(): string[] {
  const raw = process.env.STRATEGY_FEE_EXEMPT_WALLETS
  const list = raw ? raw.split(",") : DEFAULT_OWNER_WALLETS
  return list.map((wallet) => wallet.trim().toLowerCase()).filter(Boolean)
}

function configuredFeePct(): number {
  const raw = Number(process.env.STRATEGY_PERFORMANCE_FEE_PCT ?? DEFAULT_PERFORMANCE_FEE_PCT)
  if (!Number.isFinite(raw) || raw < 0 || raw > 50) return DEFAULT_PERFORMANCE_FEE_PCT
  return raw
}

/**
 * Strategy usage fee policy.
 *
 * - The platform demo owner and the configured owner wallet(s) are exempt.
 * - External wallets pay a performance fee on positive net profit (default
 *   20%, configurable via STRATEGY_PERFORMANCE_FEE_PCT).
 * - This is an accounting/estimate policy. Live collection still requires an
 *   authorized settlement/invoice path; paper seats never charge real money.
 */
export function strategyFeePolicy(owner: string): StrategyFeePolicy {
  const scope = owner.toLowerCase()
  if (scope === "platform") {
    return {
      performanceFeePct: 0,
      exempt: true,
      reason: "platform",
      basis: "net_profit",
    }
  }
  if (exemptWallets().includes(scope)) {
    return {
      performanceFeePct: 0,
      exempt: true,
      reason: "owner",
      basis: "net_profit",
    }
  }
  return {
    performanceFeePct: configuredFeePct(),
    exempt: false,
    reason: "external",
    basis: "net_profit",
  }
}

export function estimatePerformanceFee(
  netPnl: number,
  policy: StrategyFeePolicy,
): number {
  if (policy.exempt || !Number.isFinite(netPnl) || netPnl <= 0) return 0
  return Math.round(netPnl * policy.performanceFeePct) / 100
}
