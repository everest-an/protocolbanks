import type { AiSpendBreakdownRow, AiSpendDailyPoint, AiSpendSummary } from "./types"

function round(value: number, digits = 2): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function breakdown(
  rows: Array<{ key: string; label: string; share: number }>,
  totals: { costUsd: number; requests: number; totalTokens: number },
): AiSpendBreakdownRow[] {
  return rows.map((row) => {
    const costUsd = round(totals.costUsd * row.share)
    return {
      key: row.key,
      label: row.label,
      costUsd,
      requests: Math.round(totals.requests * row.share),
      tokens: Math.round(totals.totalTokens * row.share),
      share: round(row.share * 100, 1),
    }
  })
}

/** Deterministic sample data for test mode. Clearly labelled in the UI. */
export function buildDemoAiSpendSummary(days = 30): AiSpendSummary {
  const safeDays = Math.min(90, Math.max(7, Math.round(days)))
  const daily: AiSpendDailyPoint[] = []
  const today = new Date()
  today.setUTCHours(0, 0, 0, 0)

  let totalCost = 0
  let totalRequests = 0
  let totalTokens = 0

  for (let i = safeDays - 1; i >= 0; i -= 1) {
    const date = new Date(today)
    date.setUTCDate(today.getUTCDate() - i)
    const wave = 18 + 9 * Math.sin((safeDays - i) / 3.1)
    const weekday = date.getUTCDay()
    const weekdayFactor = weekday === 0 || weekday === 6 ? 0.45 : 1
    const costUsd = round((wave + ((safeDays - i) % 7 === 5 ? 7 : 0)) * weekdayFactor)
    const requests = Math.round(costUsd * 11)
    const tokens = Math.round(costUsd * 18_000)

    totalCost += costUsd
    totalRequests += requests
    totalTokens += tokens
    daily.push({
      date: date.toISOString().slice(0, 10),
      costUsd,
      requests,
      tokens,
    })
  }

  totalCost = round(totalCost)
  const totals = {
    costUsd: totalCost,
    requests: totalRequests,
    inputTokens: Math.round(totalTokens * 0.52),
    cachedInputTokens: Math.round(totalTokens * 0.18),
    outputTokens: Math.round(totalTokens * 0.3),
    totalTokens,
  }

  return {
    generatedAt: new Date().toISOString(),
    days: safeDays,
    totals,
    daily,
    models: breakdown(
      [
        { key: "anthropic:claude-sonnet-4-5", label: "Claude Sonnet 4.5", share: 0.55 },
        { key: "openai:gpt-4.1", label: "GPT-4.1", share: 0.25 },
        { key: "anthropic:claude-haiku-4-5", label: "Claude Haiku 4.5", share: 0.12 },
        { key: "google:gemini-2.5-flash", label: "Gemini 2.5 Flash", share: 0.08 },
      ],
      totals,
    ),
    agents: breakdown(
      [
        { key: "support", label: "Support triage", share: 0.35 },
        { key: "invoice", label: "Invoice reconciler", share: 0.25 },
        { key: "research", label: "Research analyst", share: 0.2 },
        { key: "trading", label: "Trading analyst", share: 0.2 },
      ],
      totals,
    ),
    customers: breakdown(
      [
        { key: "acme", label: "Acme", share: 0.4 },
        { key: "northwind", label: "Northwind", share: 0.35 },
        { key: "globex", label: "Globex", share: 0.25 },
      ],
      totals,
    ),
    workflows: breakdown(
      [
        { key: "support", label: "Support", share: 0.4 },
        { key: "finance", label: "Finance", share: 0.3 },
        { key: "research", label: "Research", share: 0.2 },
        { key: "ops", label: "Ops", share: 0.1 },
      ],
      totals,
    ),
  }
}
