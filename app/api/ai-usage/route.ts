import { NextResponse, type NextRequest } from "next/server"
import { Prisma } from "@prisma/client"
import { z } from "zod"
import { authenticateRequest } from "@/lib/middleware/api-key-auth"
import { requireAuth } from "@/lib/middleware/api-auth"
import { runWithWallet } from "@/lib/rls/context"
import { prisma } from "@/lib/prisma"
import { estimateAiCostUsd, AI_PRICE_BOOK_VERSION } from "@/lib/ai-usage/pricing"

export const dynamic = "force-dynamic"

const MAX_RECORDS = 500
const MAX_TOKEN_COUNT = 2_000_000_000
const MAX_COST_USD = 1_000_000

const recordSchema = z.object({
  provider: z.string().trim().min(1).max(64),
  model: z.string().trim().min(1).max(160),
  inputTokens: z.number().int().min(0).max(MAX_TOKEN_COUNT).optional(),
  cachedInputTokens: z.number().int().min(0).max(MAX_TOKEN_COUNT).optional(),
  outputTokens: z.number().int().min(0).max(MAX_TOKEN_COUNT).optional(),
  costUsd: z.number().min(0).max(MAX_COST_USD).optional(),
  occurredAt: z
    .string()
    .max(40)
    .refine((value) => !Number.isNaN(Date.parse(value)), "occurredAt must be an ISO date")
    .optional(),
  agentId: z.string().uuid().optional(),
  customer: z.string().trim().min(1).max(120).optional(),
  workflow: z.string().trim().min(1).max(120).optional(),
  idempotencyKey: z.string().trim().min(1).max(200).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
})

const bodySchema = z.union([
  recordSchema,
  z.object({ records: z.array(recordSchema).min(1).max(MAX_RECORDS) }),
])

type UsageInput = z.infer<typeof recordSchema>

function agentIdFromApiKey(apiKeyId: string | undefined): string | null {
  if (!apiKeyId?.startsWith("agent:")) return null
  const id = apiKeyId.slice("agent:".length)
  return id || null
}

export async function POST(request: NextRequest) {
  const apiAuth = await authenticateRequest(request, {
    requiredPermissions: ["write"],
    allowSession: true,
  })

  let ownerAddress: string
  let keyAgentId: string | null = null

  if (apiAuth.authenticated && apiAuth.ownerAddress) {
    ownerAddress = apiAuth.ownerAddress
    keyAgentId = agentIdFromApiKey(apiAuth.apiKey?.id)
  } else {
    // A presented-but-invalid key must fail; only a request with no key at all
    // may fall back to the SIWE session.
    if (apiAuth.statusCode) {
      return NextResponse.json(
        { error: apiAuth.error || "Invalid API key" },
        { status: apiAuth.statusCode },
      )
    }
    const sessionAuth = await requireAuth(request, { component: "ai-usage" })
    if (sessionAuth.error) return sessionAuth.error
    ownerAddress = sessionAuth.address
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid usage payload", issues: parsed.error.flatten() },
      { status: 400 },
    )
  }

  const records: UsageInput[] = "records" in parsed.data ? parsed.data.records : [parsed.data]
  const now = Date.now()
  const oldest = now - 2 * 365 * 24 * 60 * 60 * 1000

  const buildNormalized = () => records.map((record, index) => {
    const inputTokens = record.inputTokens ?? 0
    const cachedInputTokens = record.cachedInputTokens ?? 0
    const outputTokens = record.outputTokens ?? 0
    const occurredAt = record.occurredAt ? new Date(record.occurredAt) : new Date()

    if (occurredAt.getTime() > now + 5 * 60 * 1000) {
      throw new Error(`records[${index}].occurredAt is in the future`)
    }
    if (occurredAt.getTime() < oldest) {
      throw new Error(`records[${index}].occurredAt is older than two years`)
    }

    let costUsd = record.costUsd
    let pricedBy: "client" | "price_book" = "client"
    if (costUsd === undefined) {
      const estimate = estimateAiCostUsd({
        provider: record.provider,
        model: record.model,
        inputTokens,
        cachedInputTokens,
        outputTokens,
      })
      if (!estimate.priced) {
        throw new Error(
          `records[${index}].costUsd is required for ${record.provider}/${record.model}`,
        )
      }
      costUsd = estimate.costUsd
      pricedBy = "price_book"
    }

    const agentId = record.agentId ?? keyAgentId ?? null
    if (keyAgentId && record.agentId && record.agentId !== keyAgentId) {
      throw new Error(`records[${index}].agentId does not match this agent key`)
    }

    return {
      owner_address: ownerAddress.toLowerCase(),
      agent_id: agentId,
      customer: record.customer ?? null,
      workflow: record.workflow ?? null,
      provider: record.provider.toLowerCase(),
      model: record.model,
      input_tokens: inputTokens,
      cached_input_tokens: cachedInputTokens,
      output_tokens: outputTokens,
      cost_usd: Number(Math.max(0, costUsd).toFixed(6)),
      occurred_at: occurredAt,
      idempotency_key: record.idempotencyKey ?? null,
      metadata: {
        ...(record.metadata ?? {}),
        pricedBy,
        ...(pricedBy === "price_book" ? { priceBookVersion: AI_PRICE_BOOK_VERSION } : {}),
      } as Prisma.InputJsonValue,
    }
  })

  let normalized: ReturnType<typeof buildNormalized>
  try {
    normalized = buildNormalized()
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid usage record" },
      { status: 400 },
    )
  }

  try {
    const accepted = await runWithWallet(ownerAddress, async () => {
      const agentIds = [
        ...new Set(
          normalized
            .map((record) => record.agent_id)
            .filter((id): id is string => typeof id === "string"),
        ),
      ]

      if (agentIds.length > 0) {
        const agents = await prisma.agent.findMany({
          where: {
            owner_address: { equals: ownerAddress, mode: "insensitive" },
            id: { in: agentIds },
          },
          select: { id: true },
        })
        if (agents.length !== agentIds.length) {
          const known = new Set(agents.map((agent) => agent.id))
          const missing = agentIds.filter((id) => !known.has(id))
          throw new Error(`Unknown agentId: ${missing.join(", ")}`)
        }
      }

      const result = await prisma.aiUsageRecord.createMany({
        data: normalized,
        skipDuplicates: true,
      })
      return result.count
    })

    return NextResponse.json(
      {
        accepted,
        submitted: normalized.length,
        priceBookVersion: AI_PRICE_BOOK_VERSION,
      },
      { status: 201 },
    )
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not record usage"
    const status = message.startsWith("Unknown agentId") ? 403 : 400
    return NextResponse.json({ error: message }, { status })
  }
}
