import {
  buildForkDraft,
  canEditDefinition,
  canForkDefinition,
  canViewDefinition,
  definitionContentChanged,
  isStrategyVisibility,
  slugifyStrategyName,
  stableDefinitionJson,
  strategyOwnerLabel,
  strategyProfilePath,
  type DefinitionContentSnapshot,
  type ForkSourceShape,
} from "@/lib/strategies/definition-rules"
import {
  DEFAULT_DEFINITION_PARAMS,
  DEFINITION_FAMILIES,
  isDefinitionFamily,
  normalizeStrategyParams,
} from "@/lib/strategies/params"
import { toStrategyDefinitionView, type DefinitionRowLike } from "@/lib/strategies/definitions"
import {
  profileToReport,
  strategyProfileFilename,
  type PublicStrategyProfile,
} from "@/lib/strategies/profile"
import { PERFORMANCE_METHODOLOGY, computePerformance } from "@/lib/strategies/performance"
import type { StrategyLeaderboardEntry } from "@/lib/strategies/leaderboard"

const OWNER = "0xAbCdEf0123456789aBcDeF0123456789AbCdEf01"
const OTHER = "0x1111111111111111111111111111111111111111"

const SOURCE: ForkSourceShape = {
  id: "def-source",
  owner_address: "platform",
  name: "rules-momentum",
  summary: "Deterministic rule baseline.",
  thesis: "Trend persistence after funding flushes.",
  family: "momentum",
  params: { lookback: 24, entry: 0.8, exit: 0.2, fundingWeight: 0, takeProfitPct: 0.03, stopLossPct: 0.02 },
  tags: ["competition", "momentum"],
  visibility: "public",
  status: "active",
}

function makeRow(overrides: Partial<DefinitionRowLike> = {}): DefinitionRowLike {
  return {
    id: "def-1",
    slug: "rules-momentum",
    owner_address: OWNER,
    name: "Rules momentum",
    summary: "A test strategy",
    thesis: null,
    family: "momentum",
    params: { lookback: 24, entry: 0.8 },
    tags: ["momentum"],
    source: "manual",
    visibility: "private",
    status: "active",
    version: 1,
    forked_from_id: null,
    competition_seat_id: null,
    published_at: null,
    created_at: new Date("2026-12-01T00:00:00Z"),
    updated_at: new Date("2026-12-02T00:00:00Z"),
    ...overrides,
  }
}

function makeEntry(): StrategyLeaderboardEntry {
  const m = computePerformance({
    trades: [
      {
        pnl: 12,
        fees: 0.5,
        openedAt: "2026-12-01T00:00:00Z",
        closedAt: "2026-12-02T00:00:00Z",
      },
    ],
    startingEquity: 500,
    window: "30d",
    now: new Date("2026-12-28T00:00:00Z"),
  })
  return {
    id: "seat-1",
    rank: 1,
    ranked: true,
    unrankedReason: null,
    name: "rules-momentum",
    definitionId: "def-1",
    definitionSlug: "rules-momentum",
    profileUrl: "https://www.protocolbanks.com/strategy/rules-momentum",
    candidateId: "cand-1",
    candidateName: "Competition · rules-momentum",
    deploymentId: "dep-1",
    provider: "rules",
    model: "momentum-baseline",
    family: "momentum",
    stage: "paper",
    mode: "paper",
    status: "active",
    promotionStatus: "none",
    proposalSource: "rule",
    paramsLabel: "rules-momentum · momentum",
    rationale: "Deterministic rule baseline.",
    hypothesis: null,
    statedConfidence: null,
    budgetUsd: 500,
    startedAt: "2026-12-01T00:00:00.000Z",
    openTrades: 0,
    verifiable: false,
    metrics: m,
    windows: {
      "7d": m,
      "30d": m,
      "90d": m,
      "180d": m,
      all: m,
    },
  }
}

describe("strategy definition rules", () => {
  it("builds URL-safe slugs with a safe fallback and length cap", () => {
    expect(slugifyStrategyName("BTC Momentum, 4h!")).toBe("btc-momentum-4h")
    expect(slugifyStrategyName("Café momentum")).toBe("cafe-momentum")
    expect(slugifyStrategyName("  ___  ")).toBe("strategy")
    expect(slugifyStrategyName("")).toBe("strategy")
    const long = slugifyStrategyName("a".repeat(40) + " " + "b".repeat(40))
    expect(long.length).toBeLessThanOrEqual(48)
    expect(long.endsWith("-")).toBe(false)
    expect(strategyProfilePath("rules-momentum")).toBe("/strategy/rules-momentum")
  })

  it("validates visibility values", () => {
    expect(isStrategyVisibility("private")).toBe(true)
    expect(isStrategyVisibility("unlisted")).toBe(true)
    expect(isStrategyVisibility("public")).toBe(true)
    expect(isStrategyVisibility("draft")).toBe(false)
    expect(isStrategyVisibility(null)).toBe(false)
  })

  it("labels the platform and pseudonymizes wallets without leaking the address", () => {
    expect(strategyOwnerLabel("platform")).toBe("ProtocolBANKS")
    const label = strategyOwnerLabel(OWNER)
    expect(label).toMatch(/^Builder [0-9a-f]{6}$/)
    expect(label).toBe(strategyOwnerLabel(OWNER.toLowerCase()))
    expect(label).not.toContain("0x")
    expect(label.toLowerCase()).not.toContain(OWNER.slice(2, 10).toLowerCase())
    expect(strategyOwnerLabel(OTHER)).not.toBe(label)
  })

  it("enforces visibility, ownership and archive rules", () => {
    const base = { owner_address: OWNER, visibility: "private", status: "active" }
    expect(canViewDefinition(base)).toBe(false)
    expect(canViewDefinition(base, OTHER)).toBe(false)
    expect(canViewDefinition(base, OWNER.toUpperCase())).toBe(true)
    expect(canViewDefinition({ ...base, visibility: "public" }, OTHER)).toBe(true)
    expect(canViewDefinition({ ...base, visibility: "unlisted" }, OTHER)).toBe(true)
    expect(canViewDefinition({ ...base, visibility: "public", status: "archived" }, OTHER)).toBe(false)
    expect(canViewDefinition({ ...base, status: "archived" }, OWNER)).toBe(true)

    expect(canEditDefinition(base, OWNER)).toBe(true)
    expect(canEditDefinition(base, OTHER)).toBe(false)
    expect(canEditDefinition(base, null)).toBe(false)
  })

  it("only allows forking active public strategies owned by someone else", () => {
    expect(canForkDefinition({ ...SOURCE }, OTHER).allowed).toBe(true)
    expect(canForkDefinition({ ...SOURCE }, null).allowed).toBe(false)
    expect(canForkDefinition({ ...SOURCE }, null).reason).toMatch(/Sign in/)
    expect(canForkDefinition({ ...SOURCE, owner_address: OWNER }, OWNER).allowed).toBe(false)
    expect(canForkDefinition({ ...SOURCE, owner_address: OWNER }, OWNER).reason).toMatch(/own/)
    expect(canForkDefinition({ ...SOURCE, visibility: "private" }, OTHER).allowed).toBe(false)
    expect(canForkDefinition({ ...SOURCE, visibility: "unlisted" }, OTHER).allowed).toBe(false)
    expect(canForkDefinition({ ...SOURCE, status: "archived" }, OTHER).allowed).toBe(false)
  })

  it("builds a private, version-1 fork draft with cloned params and a bounded name", () => {
    const draft = buildForkDraft(SOURCE, OWNER)
    expect(draft.owner_address).toBe(OWNER.toLowerCase())
    expect(draft.name).toBe("rules-momentum (fork)")
    expect(draft.visibility).toBe("private")
    expect(draft.status).toBe("active")
    expect(draft.version).toBe(1)
    expect(draft.source).toBe("fork")
    expect(draft.forked_from_id).toBe("def-source")
    expect(draft.summary).toBe(SOURCE.summary)
    expect(draft.thesis).toBe(SOURCE.thesis)

    draft.params.lookback = 999
    expect(SOURCE.params.lookback).toBe(24)

    const longName = buildForkDraft({ ...SOURCE, name: "x".repeat(80) }, OWNER).name
    expect(longName.length).toBeLessThanOrEqual(80)
    expect(longName.endsWith(" (fork)")).toBe(true)
  })
})

describe("definition revisions & content change detection", () => {
  it("ignores params key order and detects real content changes", () => {
    const base: DefinitionContentSnapshot = {
      name: "Rules momentum",
      summary: "summary",
      thesis: null,
      family: "momentum",
      params: { lookback: 24, entry: 0.8, nested: { b: 2, a: 1 } },
      tags: ["momentum", "test"],
    }
    expect(
      definitionContentChanged(base, {
        ...base,
        params: { nested: { a: 1, b: 2 }, entry: 0.8, lookback: 24 },
      }),
    ).toBe(false)
    expect(
      stableDefinitionJson({ b: 1, a: { y: 2, x: 1 } }),
    ).toBe(stableDefinitionJson({ a: { x: 1, y: 2 }, b: 1 }))
    expect(definitionContentChanged(base, { ...base, params: { ...base.params, lookback: 48 } })).toBe(true)
    expect(definitionContentChanged(base, { ...base, name: "Renamed" })).toBe(true)
    expect(definitionContentChanged(base, { ...base, summary: "new" })).toBe(true)
    expect(definitionContentChanged(base, { ...base, thesis: "mechanism" })).toBe(true)
    expect(definitionContentChanged(base, { ...base, family: "mean_reversion" })).toBe(true)
    expect(definitionContentChanged(base, { ...base, tags: ["momentum"] })).toBe(true)
  })

  it("exposes revisionCount on definition views", () => {
    expect(toStrategyDefinitionView(makeRow({ _count: { forks: 1, revisions: 3 } }), null).revisionCount).toBe(3)
    expect(toStrategyDefinitionView(makeRow(), null).revisionCount).toBe(1)
  })
})

describe("strategy parameter normalization", () => {
  it("supports exactly the three paper-runtime families", () => {
    expect([...DEFINITION_FAMILIES]).toEqual(["momentum", "mean_reversion", "funding_carry"])
    expect(isDefinitionFamily("momentum")).toBe(true)
    expect(isDefinitionFamily("martingale")).toBe(false)
    expect(normalizeStrategyParams("martingale", {})).toBeNull()
    expect(normalizeStrategyParams("momentum", null)).toBeNull()
    expect(normalizeStrategyParams("momentum", [])).toBeNull()
  })

  it("clamps out-of-range momentum values to the runtime bounds", () => {
    const params = normalizeStrategyParams("momentum", {
      lookback: 999,
      entry: 9,
      exit: 0.01,
      fundingWeight: 5,
      takeProfitPct: 1,
      stopLossPct: 0.001,
    })
    expect(params).toEqual({
      lookback: 96,
      entry: 1.5,
      exit: 0.1,
      fundingWeight: 0.6,
      takeProfitPct: 0.05,
      stopLossPct: 0.01,
    })
  })

  it("uses defaults, clamps mean reversion, and keeps funding carry exit at half entry", () => {
    expect(normalizeStrategyParams("momentum", {})).toEqual(DEFAULT_DEFINITION_PARAMS.momentum)
    expect(normalizeStrategyParams("mean_reversion", { entry: 0.1, exit: 9 })).toMatchObject({
      entry: 0.8,
      exit: 0.5,
    })
    const carry = normalizeStrategyParams("funding_carry", { entry: 0.001 })
    expect(carry).not.toBeNull()
    expect(carry!.entry).toBeCloseTo(0.00005, 10)
    expect(carry!.exit).toBeCloseTo(0.000025, 10)
    expect(carry!.lookback).toBe(24)
  })
})

describe("strategy definition view and profile reports", () => {
  it("never exposes owner_address and only links public/unlisted profiles", () => {
    const privateOwn = toStrategyDefinitionView(makeRow(), OWNER)
    expect(privateOwn.isOwner).toBe(true)
    expect(privateOwn.profileUrl).toBeNull()
    expect(JSON.stringify(privateOwn)).not.toContain(OWNER.toLowerCase())
    expect(JSON.stringify(privateOwn)).not.toContain("owner_address")
    expect(privateOwn.ownerLabel).toMatch(/^Builder /)

    const publicView = toStrategyDefinitionView(
      makeRow({
        visibility: "public",
        published_at: new Date("2026-12-03T00:00:00Z"),
        _count: { forks: 2 },
        forkedFrom: { id: "def-source", slug: "rules-momentum", name: "rules-momentum" },
      }),
      OTHER,
    )
    expect(publicView.isOwner).toBe(false)
    expect(publicView.profileUrl).toBe("/strategy/rules-momentum")
    expect(publicView.forks).toBe(2)
    expect(publicView.forkedFrom).toEqual({
      id: "def-source",
      slug: "rules-momentum",
      name: "rules-momentum",
    })

    const unlisted = toStrategyDefinitionView(makeRow({ visibility: "unlisted" }), null)
    expect(unlisted.profileUrl).toBe("/strategy/rules-momentum")

    const invalid = toStrategyDefinitionView(makeRow({ visibility: "weird" }), null)
    expect(invalid.visibility).toBe("private")
    expect(invalid.profileUrl).toBeNull()
  })

  it("turns a seat-backed profile into a single-entry branded report", () => {
    const entry = makeEntry()
    const profile: PublicStrategyProfile = {
      definition: toStrategyDefinitionView(
        makeRow({ owner_address: "platform", visibility: "public", competition_seat_id: "seat-1" }),
        null,
      ),
      entry,
      series: null,
      recentTrades: [],
      window: "30d",
      methodology: PERFORMANCE_METHODOLOGY,
      disclaimer: "disclaimer text",
      generatedAt: "2026-12-28T00:00:00.000Z",
    }
    const report = profileToReport(profile)
    expect(report).not.toBeNull()
    expect(report!.entries).toEqual([entry])
    expect(report!.window).toBe("30d")
    expect(report!.sort).toBe("score")
    expect(report!.disclaimer).toBe("disclaimer text")

    expect(profileToReport({ ...profile, entry: null })).toBeNull()
    expect(
      strategyProfileFilename("rules-momentum", "30d", "2026-12-28T00:00:00.000Z", "pdf"),
    ).toBe("protocolbanks-strategy-rules-momentum-30d-2026-12-28.pdf")
    expect(
      strategyProfileFilename("rules-momentum", "all", "2026-12-28T00:00:00.000Z", "csv"),
    ).toBe("protocolbanks-strategy-rules-momentum-all-2026-12-28.csv")
  })
})
