import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import type { StrategyFamily } from "./backtest"

interface CuratedSpec {
  key: string
  name: string
  summary: string
  family: StrategyFamily
  tags: string[]
}

const CURATED: CuratedSpec[] = [
  {
    key: "curated:momentum-funding",
    name: "Momentum + Funding (curated)",
    summary:
      "Risk-adjusted momentum with an optional hourly funding tilt. Long/short BTC, ETH and SOL perps with a stop, take-profit and signal fade.",
    family: "momentum",
    tags: ["momentum", "funding", "perpetuals", "hyperliquid"],
  },
  {
    key: "curated:mean-reversion",
    name: "Mean Reversion (curated)",
    summary:
      "Fades stretched moves using a rolling z-score. Exits when the z-score returns toward zero; fixed stop and take-profit.",
    family: "mean_reversion",
    tags: ["mean-reversion", "perpetuals", "hyperliquid"],
  },
  {
    key: "curated:funding-carry",
    name: "Funding Carry (curated)",
    summary:
      "Takes the side paid by hourly funding: short when funding is positive, long when it is negative, with a fixed stop and take-profit.",
    family: "funding_carry",
    tags: ["funding", "carry", "perpetuals", "hyperliquid"],
  },
  {
    key: "curated:trend",
    name: "Trend Following (curated)",
    summary:
      "Fast/slow SMA spread with a minimum threshold, long above the spread and short below it, with fixed stop and take-profit.",
    family: "trend",
    tags: ["trend", "sma", "perpetuals", "hyperliquid"],
  },
  {
    key: "curated:breakout",
    name: "Breakout (curated)",
    summary:
      "Closing-price Donchian breakout: long above the prior channel high, short below the prior channel low; exits when price returns inside the channel.",
    family: "breakout",
    tags: ["breakout", "donchian", "perpetuals", "hyperliquid"],
  },
  {
    key: "curated:cross-sectional",
    name: "Cross-Sectional Momentum (curated)",
    summary:
      "Ranks BTC/ETH/SOL by momentum, longs the strongest and shorts the weakest with equal notional, rebalanced every 1–2 days. Validation-only until the runtime supports portfolio allocation.",
    family: "cross_sectional_momentum",
    tags: ["cross-sectional", "momentum", "portfolio", "validation-only"],
  },
  {
    key: "curated:cross-sectional-mean-reversion",
    name: "Cross-Sectional Mean Reversion (curated)",
    summary:
      "Ranks BTC/ETH/SOL by the prior move, longs the weakest and shorts the strongest with equal notional, rebalanced every 1–2 days. Validation-only until the runtime supports portfolio allocation.",
    family: "cross_sectional_mean_reversion",
    tags: ["cross-sectional", "mean-reversion", "portfolio", "validation-only"],
  },
]

export async function ensureCuratedCandidates(): Promise<Map<StrategyFamily, { id: string; name: string }>> {
  const result = new Map<StrategyFamily, { id: string; name: string }>()

  for (const spec of CURATED) {
    const candidate = await prisma.strategyCandidate.upsert({
      where: { source_key: spec.key },
      create: {
        source_key: spec.key,
        source_type: "curated",
        source_url: "https://www.protocolbanks.com/strategies",
        name: spec.name,
        summary: spec.summary,
        license: "PROPRIETARY",
        strategy_type: "logic",
        status: "discovered",
        runtime_supported: !spec.family.startsWith("cross_sectional"),
        tags: spec.tags,
        metadata: {
          curated: true,
          family: spec.family,
          runtime: spec.family.startsWith("cross_sectional") ? "unsupported" : "supported",
        } as Prisma.InputJsonValue,
      },
      update: {
        name: spec.name,
        summary: spec.summary,
        runtime_supported: !spec.family.startsWith("cross_sectional"),
        tags: spec.tags,
        last_seen_at: new Date(),
        metadata: {
          curated: true,
          family: spec.family,
          runtime: spec.family.startsWith("cross_sectional") ? "unsupported" : "supported",
        } as Prisma.InputJsonValue,
      },
    })
    result.set(spec.family, { id: candidate.id, name: candidate.name })
  }

  return result
}
