import {
  buyHoldReturnPct,
  competitionWallet,
  DEFAULT_COMPETITION_SEATS,
  isSeatEligible,
  MIN_RANKED_TRADES,
  modelCalibration,
  parseCompetitionProposal,
  rankCompetitionSeats,
  summarizeClosedTrades,
  type CompetitionSeatView,
} from "../strategies/competition"

describe("model competition", () => {
  test("seats include rule baselines, free OpenRouter models and DeepSeek", () => {
    expect(DEFAULT_COMPETITION_SEATS.length).toBe(6)
    expect(DEFAULT_COMPETITION_SEATS.filter((seat) => seat.provider === "openrouter").length).toBe(3)
    expect(DEFAULT_COMPETITION_SEATS.filter((seat) => seat.provider === "deepseek").length).toBe(1)
    for (const seat of DEFAULT_COMPETITION_SEATS.filter((item) => item.provider === "openrouter")) {
      expect(seat.model.endsWith(":free") || seat.model === "openrouter/free").toBe(true)
    }
  })

  test("paper wallets are deterministic, unique and scoped by owner", () => {
    const a = competitionWallet("platform", "rules-momentum")
    const b = competitionWallet("platform", "rules-momentum")
    const c = competitionWallet("platform", "rules-nemotron")
    const ownerA = competitionWallet("0xaaa", "rules-momentum")
    const ownerB = competitionWallet("0xbbb", "rules-momentum")
    expect(a).toBe(b)
    expect(a).not.toBe(c)
    expect(ownerA).not.toBe(ownerB)
    expect(ownerA).toMatch(/^0x[0-9a-f]{40}$/)
  })

  test("parses and clamps a model proposal", () => {
    const proposal = parseCompetitionProposal(
      '```json\n{"family":"momentum","lookback":999,"entry":9,"exit":0.01,"fundingWeight":5,"takeProfitPct":1,"stopLossPct":0.001,"rationale":"test"}\n```',
    )
    expect(proposal).not.toBeNull()
    expect(proposal!.family).toBe("momentum")
    expect(proposal!.params.lookback).toBe(96)
    expect(proposal!.params.entry).toBe(1.5)
    expect(proposal!.params.exit).toBe(0.1)
    expect(proposal!.params.fundingWeight).toBe(0.6)
    expect(proposal!.params.takeProfitPct).toBe(0.05)
    expect(proposal!.params.stopLossPct).toBe(0.01)
  })

  test("funding carry exit is half of entry", () => {
    const proposal = parseCompetitionProposal(
      '{"family":"funding_carry","lookback":24,"entry":0.00002,"takeProfitPct":0.02,"stopLossPct":0.02}',
    )
    expect(proposal).not.toBeNull()
    expect(proposal!.family).toBe("funding_carry")
    expect(proposal!.params.exit).toBeCloseTo(0.00001)
  })

  test("rejects unknown families and non-JSON", () => {
    expect(parseCompetitionProposal("not json")).toBeNull()
    expect(parseCompetitionProposal('{"family":"martingale"}')).toBeNull()
  })
})

describe("leaderboard accounting and ranking", () => {
  test("net PnL does not subtract fees a second time (pnl is already net)", () => {
    const summary = summarizeClosedTrades([
      { pnl: 10, fees: 1 },
      { pnl: -4, fees: 1 },
    ])
    expect(summary.closedTrades).toBe(2)
    expect(summary.netPnl).toBe(6)
    expect(summary.fees).toBe(2)
    expect(summary.winRate).toBe(50)
  })

  test("buy & hold benchmark is measured from the first candle at/after start to the last at/before end", () => {
    const series = [
      { t: 0, c: 100 },
      { t: 3_600_000, c: 110 },
      { t: 7_200_000, c: 120 },
      { t: 10_800_000, c: 132 },
    ]
    expect(buyHoldReturnPct(series, 3_600_000, 10_800_000)).toBeCloseTo(20, 6)
    expect(buyHoldReturnPct(series, 3_600_000, 3_600_000)).toBeNull()
    expect(buyHoldReturnPct([], 0, 1)).toBeNull()
    expect(buyHoldReturnPct(series, 10_800_000, 3_600_000)).toBeNull()
  })

  test("fallback seats are never eligible for promotion", () => {
    const base = {
      status: "active",
      promotionStatus: "none",
      proposalSource: "rules",
      ageMs: 31 * 86_400_000,
      closedTrades: 20,
      returnPct: 5,
      maxDrawdownPct: 3,
      netPnl: 30,
      fees: 5,
      estimatedFee: 5,
    }
    expect(isSeatEligible(base)).toBe(true)
    expect(isSeatEligible({ ...base, proposalSource: "fallback" })).toBe(false)
    expect(isSeatEligible({ ...base, closedTrades: 19 })).toBe(false)
    expect(isSeatEligible({ ...base, maxDrawdownPct: 10.5 })).toBe(false)
    expect(isSeatEligible({ ...base, netPnl: 4, estimatedFee: 5 })).toBe(false)
    expect(isSeatEligible({ ...base, ageMs: 29 * 86_400_000 })).toBe(false)
    // 2x fee stress: a seat that only clears the gate before fees are charged twice fails.
    expect(isSeatEligible({ ...base, netPnl: 8, fees: 5, estimatedFee: 5 })).toBe(false)
  })

  test("ranks by risk-adjusted excess return and leaves fallback / low-sample seats unranked", () => {
    const seat = (overrides: {
      id: string
      name: string
      proposalSource?: string
      closedTrades?: number
      returnPct?: number
      maxDrawdownPct?: number
      excessReturnPct?: number | null
    }): CompetitionSeatView => ({
      id: overrides.id,
      name: overrides.name,
      provider: "rules",
      model: "baseline",
      family: "momentum",
      paramsLabel: "momentum",
      rationale: null,
      hypothesis: null,
      confidence: null,
      proposalSource: overrides.proposalSource ?? "rule",
      lastError: null,
      walletAddress: "0x" + "1".repeat(40),
      candidateId: "cand-1",
      deploymentId: "dep-1",
      budgetUsd: 500,
      status: "active",
      promotionStatus: "none",
      startedAt: new Date(0).toISOString(),
      lastProposedAt: new Date(0).toISOString(),
      lastTickAt: null,
      agentStatus: "running",
      metrics: {
        equity: 500,
        returnPct: overrides.returnPct ?? 0,
        maxDrawdownPct: overrides.maxDrawdownPct ?? 0,
        netPnl: 0,
        fees: 0,
        estimatedFee: 0,
        netPnlAfterFee: 0,
        stressNetPnlAfterFee: 0,
        benchmarkReturnPct: null,
        excessReturnPct: overrides.excessReturnPct === undefined ? null : overrides.excessReturnPct,
        rankScore: 0,
        closedTrades: overrides.closedTrades ?? 0,
        openTrades: 0,
        winRate: 0,
        positions: 0,
        openPositionsPnl: 0,
        trades: overrides.closedTrades ?? 0,
      },
      eligible: false,
      rank: 0,
      ranked: false,
    })

    const validMomentum = seat({
      id: "a",
      name: "valid-momentum",
      closedTrades: MIN_RANKED_TRADES,
      returnPct: 5,
      maxDrawdownPct: 2,
      excessReturnPct: 2,
    })
    const higherRatio = seat({
      id: "b",
      name: "higher-ratio",
      closedTrades: 10,
      returnPct: 10,
      maxDrawdownPct: 8,
      excessReturnPct: null,
    })
    const fallback = seat({
      id: "c",
      name: "fallback-seat",
      proposalSource: "fallback",
      closedTrades: 20,
      returnPct: 99,
      maxDrawdownPct: 0.5,
      excessReturnPct: 90,
    })
    const fewTrades = seat({
      id: "d",
      name: "few-trades",
      closedTrades: 3,
      returnPct: 20,
      maxDrawdownPct: 5,
      excessReturnPct: 15,
    })

    const ordered = rankCompetitionSeats([validMomentum, higherRatio, fallback, fewTrades])

    expect(ordered.map((s) => s.id)).toEqual(["b", "a", "c", "d"])
    expect(ordered[0].rank).toBe(1)
    expect(ordered[0].ranked).toBe(true)
    expect(ordered[0].metrics.rankScore).toBeCloseTo(1.25, 3)
    expect(ordered[1].rank).toBe(2)
    expect(ordered[1].ranked).toBe(true)
    expect(ordered[1].metrics.rankScore).toBeCloseTo(1, 3)
    expect(ordered[2].rank).toBe(0)
    expect(ordered[2].ranked).toBe(false)
    expect(ordered[3].rank).toBe(0)
    expect(ordered[3].ranked).toBe(false)
  })
})

describe("hypothesis, confidence and model calibration", () => {
  test("proposal parses hypothesis and clamps confidence", () => {
    const withFields = parseCompetitionProposal(
      '{"family":"momentum","lookback":24,"entry":0.8,"exit":0.2,"takeProfitPct":0.03,"stopLossPct":0.02,"rationale":"r","hypothesis":"trend persists in high dispersion","confidence":2}',
    )
    expect(withFields).not.toBeNull()
    expect(withFields!.hypothesis).toBe("trend persists in high dispersion")
    expect(withFields!.confidence).toBe(1)

    const defaults = parseCompetitionProposal('{"family":"momentum"}')
    expect(defaults).not.toBeNull()
    expect(defaults!.hypothesis).toBe("")
    expect(defaults!.confidence).toBe(0.5)
  })

  test("model calibration compares stated confidence with realised outcomes", () => {
    const calibrationSeat = (overrides: {
      id: string
      proposalSource?: string
      confidence: number | null
      returnPct: number
      excessReturnPct?: number | null
      closedTrades?: number
    }): CompetitionSeatView => ({
      id: overrides.id,
      name: overrides.id,
      provider: "openrouter",
      model: "model-a",
      family: "momentum",
      paramsLabel: "momentum",
      rationale: null,
      hypothesis: "h",
      confidence: overrides.confidence,
      proposalSource: overrides.proposalSource ?? "llm",
      lastError: null,
      walletAddress: "0x" + "1".repeat(40),
      candidateId: "cand-1",
      deploymentId: "dep-1",
      budgetUsd: 500,
      status: "active",
      promotionStatus: "none",
      startedAt: new Date(0).toISOString(),
      lastProposedAt: new Date(0).toISOString(),
      lastTickAt: null,
      agentStatus: "running",
      metrics: {
        equity: 500,
        returnPct: overrides.returnPct,
        maxDrawdownPct: 1,
        netPnl: 0,
        fees: 0,
        estimatedFee: 0,
        netPnlAfterFee: 0,
        stressNetPnlAfterFee: 0,
        benchmarkReturnPct: null,
        excessReturnPct: overrides.excessReturnPct ?? null,
        rankScore: 0,
        closedTrades: overrides.closedTrades ?? 20,
        openTrades: 0,
        winRate: 0,
        positions: 0,
        openPositionsPnl: 0,
        trades: overrides.closedTrades ?? 20,
      },
      eligible: false,
      rank: 0,
      ranked: false,
    })

    const rows = modelCalibration([
      calibrationSeat({ id: "win", confidence: 0.8, returnPct: 5 }),
      calibrationSeat({ id: "loss", confidence: 0.3, returnPct: -2 }),
      calibrationSeat({ id: "fallback", proposalSource: "fallback", confidence: 0.9, returnPct: 9 }),
      calibrationSeat({ id: "few", confidence: 0.9, returnPct: 9, closedTrades: 2 }),
      calibrationSeat({ id: "no-conf", confidence: null, returnPct: 9 }),
    ])
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      provider: "openrouter",
      model: "model-a",
      seats: 2,
      meanConfidence: 0.55,
      hitRate: 0.5,
    })
    expect(rows[0].brier).toBeCloseTo((0.2 ** 2 + 0.3 ** 2) / 2, 4)
  })
})
