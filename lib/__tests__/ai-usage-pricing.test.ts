import { estimateAiCostUsd } from "../ai-usage/pricing"

describe("AI price book", () => {
  test("prices Claude Sonnet input, cache and output separately", () => {
    const result = estimateAiCostUsd({
      provider: "anthropic",
      model: "claude-sonnet-4-5",
      inputTokens: 1_000_000,
      cachedInputTokens: 1_000_000,
      outputTokens: 1_000_000,
    })

    expect(result.priced).toBe(true)
    // 3 + 0.3 (10% cache read) + 15
    expect(result.costUsd).toBe(18.3)
  })

  test("uses the longest model match so gpt-4o-mini does not use gpt-4o rates", () => {
    const mini = estimateAiCostUsd({
      provider: "openai",
      model: "gpt-4o-mini-2024-07-18",
      inputTokens: 1_000_000,
      cachedInputTokens: 0,
      outputTokens: 1_000_000,
    })

    expect(mini.costUsd).toBe(0.75)
  })

  test("accepts provider aliases", () => {
    const result = estimateAiCostUsd({
      provider: "claude",
      model: "claude-3-5-haiku",
      inputTokens: 1_000_000,
      cachedInputTokens: 0,
      outputTokens: 0,
    })

    expect(result.costUsd).toBe(0.8)
  })

  test("returns priced=false for an unknown model", () => {
    const result = estimateAiCostUsd({
      provider: "unknown",
      model: "mystery-model",
      inputTokens: 1_000_000,
      cachedInputTokens: 0,
      outputTokens: 0,
    })

    expect(result.priced).toBe(false)
    expect(result.costUsd).toBe(0)
  })
})
