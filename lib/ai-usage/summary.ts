import { prisma } from "@/lib/prisma"
import type {
  AiSpendBreakdownRow,
  AiSpendDailyPoint,
  AiSpendSummary,
  AiSpendTotals,
} from "./types"

interface TotalsRow {
  costUsd: number
  requests: number
  inputTokens: number
  cachedInputTokens: number
  outputTokens: number
}

interface DailyRow {
  date: string
  costUsd: number
  requests: number
  tokens: number
}

interface DimensionRow {
  key: string | null
  costUsd: number
  requests: number
  tokens: number
}

function num(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value ?? 0)
  return Number.isFinite(parsed) ? parsed : 0
}

function startOfUtcDay(date: Date): Date {
  const copy = new Date(date)
  copy.setUTCHours(0, 0, 0, 0)
  return copy
}

function breakdown(rows: DimensionRow[], totalCost: number): AiSpendBreakdownRow[] {
  return rows.map((row) => {
    const costUsd = num(row.costUsd)
    return {
      key: row.key ?? "unassigned",
      label: row.key ?? "Unassigned",
      costUsd: Number(costUsd.toFixed(6)),
      requests: Math.round(num(row.requests)),
      tokens: Math.round(num(row.tokens)),
      share: totalCost > 0 ? Number(((costUsd / totalCost) * 100).toFixed(1)) : 0,
    }
  })
}

export async function buildAiSpendSummary(
  ownerAddress: string,
  days = 30,
): Promise<AiSpendSummary> {
  const safeDays = Math.min(365, Math.max(1, Math.round(days)))
  const since = startOfUtcDay(new Date())
  since.setUTCDate(since.getUTCDate() - (safeDays - 1))
  const owner = ownerAddress.toLowerCase()

  const [totalsRows, dailyRows, modelRows, agentRows, customerRows, workflowRows] =
    await Promise.all([
      prisma.$queryRaw<TotalsRow[]>`
        SELECT
          COALESCE(SUM(cost_usd), 0)::float8 AS "costUsd",
          COUNT(*)::float8 AS "requests",
          COALESCE(SUM(input_tokens), 0)::float8 AS "inputTokens",
          COALESCE(SUM(cached_input_tokens), 0)::float8 AS "cachedInputTokens",
          COALESCE(SUM(output_tokens), 0)::float8 AS "outputTokens"
        FROM ai_usage_records
        WHERE owner_address = ${owner} AND occurred_at >= ${since}
      `,
      prisma.$queryRaw<DailyRow[]>`
        SELECT
          to_char(date_trunc('day', occurred_at), 'YYYY-MM-DD') AS "date",
          COALESCE(SUM(cost_usd), 0)::float8 AS "costUsd",
          COUNT(*)::float8 AS "requests",
          COALESCE(SUM(input_tokens + cached_input_tokens + output_tokens), 0)::float8 AS "tokens"
        FROM ai_usage_records
        WHERE owner_address = ${owner} AND occurred_at >= ${since}
        GROUP BY 1
        ORDER BY 1
      `,
      prisma.$queryRaw<Array<{ key: string | null; provider: string; model: string; costUsd: number; requests: number; tokens: number }>>`
        SELECT
          provider || ' / ' || model AS "key",
          provider,
          model,
          COALESCE(SUM(cost_usd), 0)::float8 AS "costUsd",
          COUNT(*)::float8 AS "requests",
          COALESCE(SUM(input_tokens + cached_input_tokens + output_tokens), 0)::float8 AS "tokens"
        FROM ai_usage_records
        WHERE owner_address = ${owner} AND occurred_at >= ${since}
        GROUP BY provider, model
        ORDER BY "costUsd" DESC
        LIMIT 12
      `,
      prisma.$queryRaw<DimensionRow[]>`
        SELECT
          agent_id AS "key",
          COALESCE(SUM(cost_usd), 0)::float8 AS "costUsd",
          COUNT(*)::float8 AS "requests",
          COALESCE(SUM(input_tokens + cached_input_tokens + output_tokens), 0)::float8 AS "tokens"
        FROM ai_usage_records
        WHERE owner_address = ${owner} AND occurred_at >= ${since}
        GROUP BY agent_id
        ORDER BY "costUsd" DESC
        LIMIT 12
      `,
      prisma.$queryRaw<DimensionRow[]>`
        SELECT
          customer AS "key",
          COALESCE(SUM(cost_usd), 0)::float8 AS "costUsd",
          COUNT(*)::float8 AS "requests",
          COALESCE(SUM(input_tokens + cached_input_tokens + output_tokens), 0)::float8 AS "tokens"
        FROM ai_usage_records
        WHERE owner_address = ${owner} AND occurred_at >= ${since}
        GROUP BY customer
        ORDER BY "costUsd" DESC
        LIMIT 12
      `,
      prisma.$queryRaw<DimensionRow[]>`
        SELECT
          workflow AS "key",
          COALESCE(SUM(cost_usd), 0)::float8 AS "costUsd",
          COUNT(*)::float8 AS "requests",
          COALESCE(SUM(input_tokens + cached_input_tokens + output_tokens), 0)::float8 AS "tokens"
        FROM ai_usage_records
        WHERE owner_address = ${owner} AND occurred_at >= ${since}
        GROUP BY workflow
        ORDER BY "costUsd" DESC
        LIMIT 12
      `,
    ])

  const rawTotals = totalsRows[0]
  const totalCostUsd = num(rawTotals?.costUsd)
  const totals: AiSpendTotals = {
    costUsd: Number(totalCostUsd.toFixed(6)),
    requests: Math.round(num(rawTotals?.requests)),
    inputTokens: Math.round(num(rawTotals?.inputTokens)),
    cachedInputTokens: Math.round(num(rawTotals?.cachedInputTokens)),
    outputTokens: Math.round(num(rawTotals?.outputTokens)),
    totalTokens: Math.round(
      num(rawTotals?.inputTokens) +
        num(rawTotals?.cachedInputTokens) +
        num(rawTotals?.outputTokens),
    ),
  }

  const dailyByDate = new Map<string, DailyRow>()
  for (const row of dailyRows) dailyByDate.set(row.date, row)

  const daily: AiSpendDailyPoint[] = []
  const cursor = new Date(since)
  const today = startOfUtcDay(new Date())
  while (cursor <= today) {
    const key = cursor.toISOString().slice(0, 10)
    const row = dailyByDate.get(key)
    daily.push({
      date: key,
      costUsd: Number(num(row?.costUsd).toFixed(6)),
      requests: Math.round(num(row?.requests)),
      tokens: Math.round(num(row?.tokens)),
    })
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }

  // Resolve agent IDs to names without leaking agents from another tenant.
  const agentIds = agentRows.map((row) => row.key).filter((id): id is string => Boolean(id))
  const agentNames = new Map<string, string>()
  if (agentIds.length > 0) {
    const agents = await prisma.agent.findMany({
      where: {
        owner_address: { equals: ownerAddress, mode: "insensitive" },
        id: { in: agentIds },
      },
      select: { id: true, name: true },
    })
    for (const agent of agents) agentNames.set(agent.id, agent.name)
  }

  return {
    generatedAt: new Date().toISOString(),
    days: safeDays,
    totals,
    daily,
    models: breakdown(modelRows, totalCostUsd),
    agents: breakdown(agentRows, totalCostUsd).map((row) => ({
      ...row,
      label: agentNames.get(row.key) ?? (row.key === "unassigned" ? "Unassigned" : row.key.slice(0, 8)),
    })),
    customers: breakdown(customerRows, totalCostUsd),
    workflows: breakdown(workflowRows, totalCostUsd),
  }
}
