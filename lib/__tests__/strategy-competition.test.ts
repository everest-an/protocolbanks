import {
  competitionWallet,
  DEFAULT_COMPETITION_SEATS,
  parseCompetitionProposal,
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
