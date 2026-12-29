import {
  DIRECTORY_FAMILIES,
  DIRECTORY_SORTS,
  parseDirectoryQuery,
  sortPublicDirectoryItems,
  type DirectoryQueryInput,
  type PublicStrategyDirectoryItem,
} from "@/lib/strategies/profile"
import type { StrategyDefinitionView } from "@/lib/strategies/definitions"

function item(overrides: {
  name: string
  updatedAt: string
  forks?: number
  revisions?: number
  score?: number | null
  roi?: number | null
}): PublicStrategyDirectoryItem {
  const definition = {
    id: overrides.name,
    slug: overrides.name.toLowerCase(),
    name: overrides.name,
    updatedAt: overrides.updatedAt,
    forks: overrides.forks ?? 0,
    revisionCount: overrides.revisions ?? 1,
  } as unknown as StrategyDefinitionView
  const hasEntry = overrides.score !== undefined || overrides.roi !== undefined
  const entry = hasEntry
    ? ({
        metrics: {
          riskAdjustedScore: overrides.score ?? null,
          roiPct: overrides.roi ?? null,
        },
      } as unknown as PublicStrategyDirectoryItem["entry"])
    : null
  return { definition, entry }
}

describe("strategy directory query", () => {
  it("parses defaults and clamps unsafe values", () => {
    expect(parseDirectoryQuery()).toEqual({
      window: "30d",
      q: "",
      family: null,
      sort: "recent",
      limit: 48,
    })
    expect(
      parseDirectoryQuery({
        window: "7d",
        q: "  btc momentum  ",
        family: "momentum",
        sort: "forks",
        limit: "999",
      }),
    ).toEqual({
      window: "7d",
      q: "btc momentum",
      family: "momentum",
      sort: "forks",
      limit: 60,
    })
    const bad: DirectoryQueryInput = {
      window: "365d",
      q: "x".repeat(200),
      family: "martingale",
      sort: "magic",
      limit: "-5",
    }
    const parsed = parseDirectoryQuery(bad)
    expect(parsed.window).toBe("30d")
    expect(parsed.q.length).toBe(80)
    expect(parsed.family).toBeNull()
    expect(parsed.sort).toBe("recent")
    expect(parsed.limit).toBe(1)
    expect([...DIRECTORY_FAMILIES]).toEqual(["momentum", "mean_reversion", "funding_carry"])
    expect([...DIRECTORY_SORTS]).toEqual(["recent", "performance", "forks", "name"])
  })
})

describe("strategy directory sorting", () => {
  const items = [
    item({ name: "Charlie", updatedAt: "2026-12-02T00:00:00.000Z", forks: 1, score: 2.5, roi: 4 }),
    item({ name: "Alpha", updatedAt: "2026-12-03T00:00:00.000Z", forks: 5 }),
    item({ name: "Bravo", updatedAt: "2026-12-01T00:00:00.000Z", forks: 2, score: -0.5, roi: -2 }),
    item({ name: "Delta", updatedAt: "2026-12-04T00:00:00.000Z", forks: 1, score: null, roi: null }),
  ]

  it("sorts by recent, name and forks", () => {
    expect(sortPublicDirectoryItems(items, "recent").map((i) => i.definition.name)).toEqual([
      "Delta",
      "Alpha",
      "Charlie",
      "Bravo",
    ])
    expect(sortPublicDirectoryItems(items, "name").map((i) => i.definition.name)).toEqual([
      "Alpha",
      "Bravo",
      "Charlie",
      "Delta",
    ])
    expect(sortPublicDirectoryItems(items, "forks").map((i) => i.definition.name)).toEqual([
      "Alpha",
      "Bravo",
      "Charlie",
      "Delta",
    ])
  })

  it("sorts by risk-adjusted performance with undeployed strategies last", () => {
    expect(sortPublicDirectoryItems(items, "performance").map((i) => i.definition.name)).toEqual([
      "Charlie",
      "Bravo",
      "Delta",
      "Alpha",
    ])
  })

  it("does not mutate the input array", () => {
    const original = items.map((i) => i.definition.name)
    sortPublicDirectoryItems(items, "name")
    expect(items.map((i) => i.definition.name)).toEqual(original)
  })
})
