jest.mock("@/lib/trading/db-store", () => ({
  persistStateToDb: jest.fn().mockResolvedValue(undefined),
  recordTradeOpened: jest.fn().mockResolvedValue(undefined),
  recordTradeClosed: jest.fn().mockResolvedValue(undefined),
}))

import { TradingAgent } from "@/lib/trading/agent"
import { seedState, type TradingStore } from "@/lib/trading/store"
import { DEFAULT_RISK } from "@/lib/trading/risk"
import type { TradingState } from "@/lib/trading/types"
import type { AssetCtx } from "@/lib/trading/hyperliquid"
import type { RuntimeStrategy } from "@/lib/trading/strategy-runtime"
import {
  CROSS_SECTIONAL_BAR_MS,
  isCrossSectionalFamily,
  rankCrossSectionalLegs,
  shouldRebalanceCrossSectional,
} from "@/lib/trading/cross-sectional-runtime"

function trajectory(from: number, perBar: number, count = 120): number[] {
  const out: number[] = []
  let price = from
  for (let index = 0; index < count; index += 1) {
    out.push(price)
    price *= 1 + perBar
  }
  return out
}

const PARAMS = { lookback: 24, topN: 1, crossSectionalMode: "momentum" as const }

function ctx(markPx: string): AssetCtx {
  return {
    dayNtlVlm: "100000000",
    markPx,
    midPx: markPx,
    prevDayPx: markPx,
    funding: "0",
    openInterest: "1000",
    oraclePx: markPx,
  }
}

function stubStore(initial: TradingState): TradingStore {
  let state = initial
  return {
    get: () => state,
    mutate: (fn: (s: TradingState) => void) => {
      fn(state)
      return state
    },
    replace: (s: TradingState) => {
      state = s
    },
    reset: () => {
      state = seedState({ demoHistory: false })
      return state
    },
    save: () => {},
  } as unknown as TradingStore
}

type AgentInternals = {
  rebalanceCrossSectional: (
    strategy: RuntimeStrategy,
    ctxByCoin: Map<string, AssetCtx>,
  ) => Promise<boolean>
  client: { candles: jest.Mock }
}

describe("cross-sectional runtime helpers", () => {
  it("identifies the cross-sectional families", () => {
    expect(isCrossSectionalFamily("cross_sectional_momentum")).toBe(true)
    expect(isCrossSectionalFamily("cross_sectional_mean_reversion")).toBe(true)
    expect(isCrossSectionalFamily("momentum")).toBe(false)
  })

  it("momentum goes long the strongest and short the weakest coin", () => {
    const legs = rankCrossSectionalLegs({
      closesByCoin: { BTC: trajectory(100, 0.002), ETH: trajectory(100, 0), SOL: trajectory(100, -0.002) },
      params: PARAMS,
    })
    expect(legs.map((leg) => [leg.coin, leg.side])).toEqual([
      ["BTC", "long"],
      ["SOL", "short"],
    ])
  })

  it("mean reversion reverses the ranking", () => {
    const legs = rankCrossSectionalLegs({
      closesByCoin: { BTC: trajectory(100, 0.002), ETH: trajectory(100, 0), SOL: trajectory(100, -0.002) },
      params: { ...PARAMS, crossSectionalMode: "mean_reversion" },
    })
    expect(legs.map((leg) => [leg.coin, leg.side])).toEqual([
      ["SOL", "long"],
      ["BTC", "short"],
    ])
  })

  it("interleaves topN pairs and respects maxLegs", () => {
    const closesByCoin = {
      A: trajectory(100, 0.004),
      B: trajectory(100, 0.003),
      C: trajectory(100, 0.001),
      D: trajectory(100, -0.002),
    }
    const legs = rankCrossSectionalLegs({ closesByCoin, params: { ...PARAMS, topN: 2 } })
    expect(legs.map((leg) => [leg.coin, leg.side])).toEqual([
      ["A", "long"],
      ["D", "short"],
      ["B", "long"],
      ["C", "short"],
    ])
    expect(
      rankCrossSectionalLegs({ closesByCoin, params: { ...PARAMS, topN: 2 }, maxLegs: 3 }),
    ).toHaveLength(3)
  })

  it("returns no legs when fewer than two coins have enough history", () => {
    expect(rankCrossSectionalLegs({ closesByCoin: { BTC: trajectory(100, 0.002) }, params: PARAMS })).toEqual([])
    expect(rankCrossSectionalLegs({ closesByCoin: { BTC: [100, 101] }, params: PARAMS })).toEqual([])
  })

  it("rebalances immediately when flat and otherwise after the bar clock", () => {
    const now = Date.UTC(2026, 11, 26, 12)
    expect(shouldRebalanceCrossSectional({ rebalanceBars: 12, positionOpenedAt: [], now })).toBe(true)
    expect(
      shouldRebalanceCrossSectional({
        rebalanceBars: 12,
        positionOpenedAt: [new Date(now - 6 * CROSS_SECTIONAL_BAR_MS).toISOString()],
        now,
      }),
    ).toBe(false)
    expect(
      shouldRebalanceCrossSectional({
        rebalanceBars: 12,
        positionOpenedAt: [new Date(now - 13 * CROSS_SECTIONAL_BAR_MS).toISOString()],
        now,
      }),
    ).toBe(true)
  })
})

describe("TradingAgent cross-sectional rebalance", () => {
  const strategy: RuntimeStrategy = {
    deploymentId: "dep-1",
    family: "cross_sectional_momentum",
    params: {
      lookback: 24,
      entry: 0,
      exit: 0,
      takeProfitPct: 0.03,
      stopLossPct: 0.02,
      rebalanceBars: 12,
      topN: 1,
      crossSectionalMode: "momentum",
    },
    label: "xs test",
    coins: ["BTC", "ETH", "SOL"],
  }

  function setup(): { store: TradingStore; agent: AgentInternals } {
    const store = stubStore({ ...seedState({ demoHistory: false }), mode: "paper" })
    const agent = new TradingAgent(store, DEFAULT_RISK, null, { mode: "paper", strategy })
    const closesByCoin: Record<string, number[]> = {
      BTC: trajectory(100, 0.002),
      ETH: trajectory(100, 0),
      SOL: trajectory(100, -0.002),
    }
    ;(agent as unknown as AgentInternals).client = {
      candles: jest.fn(async (coin: string) =>
        (closesByCoin[coin] ?? []).map((close, index) => ({
          t: index,
          o: close,
          h: close,
          l: close,
          c: close,
          v: 1,
        })),
      ),
    }
    return { store, agent: agent as unknown as AgentInternals }
  }

  function market(): Map<string, AssetCtx> {
    return new Map<string, AssetCtx>([
      ["BTC", ctx("100")],
      ["ETH", ctx("100")],
      ["SOL", ctx("100")],
    ])
  }

  it("opens long top / short bottom legs on the first rebalance and does not rotate before the clock", async () => {
    const { store, agent } = setup()
    expect(await agent.rebalanceCrossSectional(strategy, market())).toBe(true)
    expect(store.get().positions.map((p) => [p.symbol, p.side])).toEqual([
      ["BTC", "long"],
      ["SOL", "short"],
    ])
    expect(store.get().positions[0].reason).toContain("cross-sectional momentum")

    expect(await agent.rebalanceCrossSectional(strategy, market())).toBe(false)
    expect(store.get().positions).toHaveLength(2)
  })
})
