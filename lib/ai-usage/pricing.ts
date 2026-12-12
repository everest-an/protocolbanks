/**
 * Reference AI price book (USD per 1,000,000 tokens).
 *
 * This is a fallback for usage reports that do not include `costUsd`. The
 * caller's own cost is always authoritative: enterprise gateways usually know
 * their committed rates, so they can send `costUsd` and this table is skipped.
 *
 * Keep the keys lower-case and version the table when prices change. Matching
 * is substring-based, longest key first, so `claude-sonnet-4-5-20250929`
 * resolves to `claude-sonnet-4-5` and `gpt-4o-mini` wins over `gpt-4o`.
 */

export interface ModelPrice {
  inputPerMillion: number
  outputPerMillion: number
  cachedInputPerMillion?: number
}

export const AI_PRICE_BOOK_VERSION = "2026-12-12"

const PRICE_BOOK: Record<string, Record<string, ModelPrice>> = {
  anthropic: {
    "claude-opus-4-1": { inputPerMillion: 15, outputPerMillion: 75 },
    "claude-opus-4": { inputPerMillion: 15, outputPerMillion: 75 },
    "claude-3-opus": { inputPerMillion: 15, outputPerMillion: 75 },
    "claude-sonnet-4-5": { inputPerMillion: 3, outputPerMillion: 15 },
    "claude-sonnet-4": { inputPerMillion: 3, outputPerMillion: 15 },
    "claude-3-7-sonnet": { inputPerMillion: 3, outputPerMillion: 15 },
    "claude-3-5-sonnet": { inputPerMillion: 3, outputPerMillion: 15 },
    "claude-haiku-4-5": { inputPerMillion: 1, outputPerMillion: 5 },
    "claude-3-5-haiku": { inputPerMillion: 0.8, outputPerMillion: 4 },
    "claude-3-haiku": { inputPerMillion: 0.25, outputPerMillion: 1.25 },
  },
  openai: {
    "gpt-4.1-nano": { inputPerMillion: 0.1, outputPerMillion: 0.4 },
    "gpt-4.1-mini": { inputPerMillion: 0.4, outputPerMillion: 1.6 },
    "gpt-4.1": { inputPerMillion: 2, outputPerMillion: 8 },
    "gpt-4o-mini": { inputPerMillion: 0.15, outputPerMillion: 0.6 },
    "gpt-4o": { inputPerMillion: 2.5, outputPerMillion: 10 },
    "o4-mini": { inputPerMillion: 1.1, outputPerMillion: 4.4 },
    "o3-mini": { inputPerMillion: 1.1, outputPerMillion: 4.4 },
    o3: { inputPerMillion: 2, outputPerMillion: 8 },
    o1: { inputPerMillion: 15, outputPerMillion: 60 },
  },
  google: {
    "gemini-2.5-pro": { inputPerMillion: 1.25, outputPerMillion: 10 },
    "gemini-2.5-flash": { inputPerMillion: 0.3, outputPerMillion: 2.5 },
    "gemini-2.0-flash": { inputPerMillion: 0.1, outputPerMillion: 0.4 },
  },
  deepseek: {
    "deepseek-reasoner": { inputPerMillion: 0.55, outputPerMillion: 2.19 },
    "deepseek-chat": { inputPerMillion: 0.27, outputPerMillion: 1.1 },
  },
  mistral: {
    "mistral-large": { inputPerMillion: 2, outputPerMillion: 6 },
    "mistral-small": { inputPerMillion: 0.2, outputPerMillion: 0.6 },
  },
}

const PROVIDER_ALIASES: Record<string, string> = {
  claude: "anthropic",
  "anthropic-api": "anthropic",
  chatgpt: "openai",
  azure: "openai",
  "azure-openai": "openai",
  gemini: "google",
  "google-ai": "google",
  "google-vertex": "google",
  vertex: "google",
}

function normalizeProvider(provider: string): string {
  const value = provider.trim().toLowerCase()
  return PROVIDER_ALIASES[value] ?? value
}

function normalizeModel(model: string): string {
  return model.trim().toLowerCase()
}

function resolvePrice(provider: string, model: string): ModelPrice | null {
  const providerKey = normalizeProvider(provider)
  const models = PRICE_BOOK[providerKey]
  if (!models) return null

  const target = normalizeModel(model)
  const keys = Object.keys(models).sort((a, b) => b.length - a.length)
  const exact = models[target]
  if (exact) return exact

  for (const key of keys) {
    if (target.includes(key) || key.includes(target)) return models[key]
  }

  return null
}

function cachedRate(provider: string, price: ModelPrice): number {
  if (typeof price.cachedInputPerMillion === "number") return price.cachedInputPerMillion
  // Anthropic cache reads are 10% of the input rate. Other providers commonly
  // discount cached input by 50%; callers with committed pricing should send
  // `costUsd` instead of relying on this fallback.
  return normalizeProvider(provider) === "anthropic"
    ? price.inputPerMillion * 0.1
    : price.inputPerMillion * 0.5
}

export interface AiCostEstimate {
  costUsd: number
  priced: boolean
  priceBookVersion: string
}

/**
 * Estimate a report's cost. `inputTokens` is uncached input; cached input is a
 * separate bucket. Returns `priced: false` when the model is not in the book —
 * the ingestion route rejects those records unless the caller supplied cost.
 */
export function estimateAiCostUsd(input: {
  provider: string
  model: string
  inputTokens: number
  cachedInputTokens: number
  outputTokens: number
}): AiCostEstimate {
  const price = resolvePrice(input.provider, input.model)
  if (!price) {
    return { costUsd: 0, priced: false, priceBookVersion: AI_PRICE_BOOK_VERSION }
  }

  const inputCost = (Math.max(0, input.inputTokens) / 1_000_000) * price.inputPerMillion
  const cachedCost =
    (Math.max(0, input.cachedInputTokens) / 1_000_000) * cachedRate(input.provider, price)
  const outputCost = (Math.max(0, input.outputTokens) / 1_000_000) * price.outputPerMillion

  return {
    costUsd: Number((inputCost + cachedCost + outputCost).toFixed(6)),
    priced: true,
    priceBookVersion: AI_PRICE_BOOK_VERSION,
  }
}
