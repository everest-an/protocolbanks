import { DEFAULT_RISK, fundingAccrualUsd, hourlyFundingRate } from "@/lib/trading/risk"
import { TradingAgent } from "@/lib/trading/agent"
import { seedState, type TradingStore } from "@/lib/trading/store"
import type { Position, TradingState } from "@/lib/trading/types"
import type { AssetCtx } from "@/lib/trading/hyperliquid"

jest.mock("@/lib/trading/db-store", () => ({
  persistStateToDb: jest.fn().mockResolvedValue(undefined),
  recordTradeOpened: jest.fn().mockResolvedValue(undefined),
  recordTradeClosed: jest.fn().mockResolvedValue(undefined),
}))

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

function ctx(overrides: Partial<AssetCtx> = {}): AssetCtx {
  return {
    dayNtlVlm: "100000000",
    markPx: "60000",
    midPx: "60000",
    prevDayPx: "59000",
    funding: "0.0001",
    openInterest: "1000",
    oraclePx: "60000",
    ...overrides,
  }
}

function openPosition(overrides: Partial<Position> = {}): Position {
  return {
    symbol: "BTC",
    side: "long",
    size: 1,
    entry: 60000,
    mark: 60000,
    allocated: 30000,
    pnl: 0,
    pnlPct: 0,
    leverage: 2,
    reason: "test fixture",
    openedAt: new Date(Date.now() - 3 * 3_600_000).toISOString(),
    ...overrides,
  }
}

type AgentInternals = {
  markPositions: (ctxByCoin: Map<string, AssetCtx>) => void
  closePosition: (p: Position) => Promise<number | null>
}

describe("funding accrual math", () => {
  it("charges longs and pays shorts when funding is positive", () => {
    expect(fundingAccrualUsd({ side: "long", notionalUsd: 60_000, hourlyRate: 0.0001, hours: 3 })).toBeCloseTo(-18, 6)
    expect(fundingAccrualUsd({ side: "short", notionalUsd: 60_000, hourlyRate: 0.0001, hours: 3 })).toBeCloseTo(18, 6)
  })

  it("returns zero for zero rate, zero hours or invalid notional", () => {
    expect(fundingAccrualUsd({ side: "long", notionalUsd: 60_000, hourlyRate: 0, hours: 3 })).toBe(0)
    expect(fundingAccrualUsd({ side: "long", notionalUsd: 60_000, hourlyRate: 0.0001, hours: 0 })).toBe(0)
    expect(fundingAccrualUsd({ side: "long", notionalUsd: 0, hourlyRate: 0.0001, hours: 3 })).toBe(0)
    expect(fundingAccrualUsd({ side: "long", notionalUsd: 60_000, hourlyRate: Number.NaN, hours: 3 })).toBe(0)
  })

  it("parses venue funding strings and treats junk as zero", () => {
    expect(hourlyFundingRate("0.0000125")).toBeCloseTo(0.0000125, 10)
    expect(hourlyFundingRate("")).toBe(0)
    expect(hourlyFundingRate("abc")).toBe(0)
    expect(hourlyFundingRate(undefined)).toBe(0)
  })

  it("uses the same fee/slippage assumptions as the walk-forward validation", () => {
    expect(DEFAULT_RISK.feeRate).toBe(0.00045)
    expect(DEFAULT_RISK.slippageRate).toBe(0.0005)
  })
})

describe("TradingAgent paper funding accrual", () => {
  it("accrues whole-hour funding into position PnL and only charges once", () => {
    const state: TradingState = {
      ...seedState({ demoHistory: false }),
      mode: "paper",
      cash: 40_000,
      positions: [openPosition()],
    }
    const store = stubStore(state)
    const agent = new TradingAgent(store, DEFAULT_RISK, null, { mode: "paper" })
    const internals = agent as unknown as AgentInternals
    const market = new Map<string, AssetCtx>([["BTC", ctx()]])

    internals.markPositions(market)
    internals.markPositions(market)

    const position = store.get().positions[0]
    expect(position.fundingHours).toBe(3)
    expect(position.fundingAccrued).toBeCloseTo(-18, 6)
    expect(position.pnl).toBeCloseTo(-18, 2)
    expect(store.get().account.tradingWallet).toBeCloseTo(40000 + 30000 - 18, 2)
  })

  it("credits a short when funding is positive and charges nothing before the first full hour", () => {
    const state: TradingState = {
      ...seedState({ demoHistory: false }),
      mode: "paper",
      cash: 40_000,
      positions: [openPosition({ side: "short" })],
    }
    const store = stubStore(state)
    const agent = new TradingAgent(store, DEFAULT_RISK, null, { mode: "paper" })
    const internals = agent as unknown as AgentInternals

    internals.markPositions(new Map<string, AssetCtx>([["BTC", ctx()]]))
    expect(store.get().positions[0].fundingAccrued).toBeCloseTo(18, 6)

    const freshState: TradingState = {
      ...seedState({ demoHistory: false }),
      mode: "paper",
      cash: 40_000,
      positions: [openPosition({ openedAt: new Date().toISOString() })],
    }
    const freshStore = stubStore(freshState)
    const freshAgent = new TradingAgent(freshStore, DEFAULT_RISK, null, { mode: "paper" })
    ;(freshAgent as unknown as AgentInternals).markPositions(new Map<string, AssetCtx>([["BTC", ctx()]]))
    expect(freshStore.get().positions[0].fundingAccrued ?? 0).toBe(0)
    expect(freshStore.get().positions[0].fundingHours ?? 0).toBe(0)
  })

  it("includes accrued funding in the realized PnL when a paper position closes", async () => {
    const state: TradingState = {
      ...seedState({ demoHistory: false }),
      mode: "paper",
      cash: 40_000,
      positions: [openPosition()],
    }
    const store = stubStore(state)
    const agent = new TradingAgent(store, DEFAULT_RISK, null, { mode: "paper" })
    const internals = agent as unknown as AgentInternals

    internals.markPositions(new Map<string, AssetCtx>([["BTC", ctx()]]))
    const pnl = await internals.closePosition(store.get().positions[0])

    // -18 funding - 27 exit fee - 27 entry fee
    expect(pnl).toBeCloseTo(-72, 2)
    expect(store.get().positions).toHaveLength(0)
  })
})
