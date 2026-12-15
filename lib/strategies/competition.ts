import { createHash } from "node:crypto"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import {
  callDeepSeek,
  callOpenRouter,
  type OpenRouterMessage,
} from "@/lib/agent/openrouter"
import type { StrategyParams } from "./backtest"
import {
  estimatePerformanceFee,
  strategyFeePolicy,
  type StrategyFeePolicy,
} from "./strategy-fees"

const OPENROUTER_SEATS: Array<{ slug: string; model: string }> = [
  { slug: "nemotron-super", model: "nvidia/nemotron-3.5-super-vl:free" },
  { slug: "nemotron-nano", model: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free" },
  { slug: "lfm-3", model: "liquid/lfm-3-1.7b:free" },
]

const DEEPSEEK_SEAT: CompetitionSeatSpec = {
  slug: "deepseek-chat",
  provider: "deepseek",
  model: "deepseek-chat",
}

export type CompetitionFamily = "momentum" | "mean_reversion" | "funding_carry"

export interface CompetitionSeatSpec {
  slug: string
  provider: "rules" | "openrouter" | "deepseek"
  model: string
  rule?: { family: CompetitionFamily; params: StrategyParams }
}

export interface CompetitionProposal {
  family: CompetitionFamily
  params: StrategyParams
  rationale: string
  provider: string
  model: string
  source: "llm" | "rule" | "fallback"
  error?: string
}

export interface CompetitionSeatView {
  id: string
  name: string
  provider: string
  model: string
  family: string
  paramsLabel: string
  rationale: string | null
  proposalSource: string
  lastError: string | null
  walletAddress: string
  candidateId: string
  deploymentId: string
  budgetUsd: number
  status: string
  promotionStatus: string
  startedAt: string
  lastProposedAt: string
  lastTickAt: string | null
  agentStatus: string | null
  metrics: {
    equity: number
    returnPct: number
    maxDrawdownPct: number
    netPnl: number
    fees: number
    estimatedFee: number
    netPnlAfterFee: number
    closedTrades: number
    openTrades: number
    winRate: number
    positions: number
    openPositionsPnl: number
    trades: number
  }
  eligible: boolean
  rank: number
}

const RULE_SEATS: CompetitionSeatSpec[] = [
  {
    slug: "rules-momentum",
    provider: "rules",
    model: "momentum-baseline",
    rule: {
      family: "momentum",
      params: {
        lookback: 24,
        entry: 0.8,
        exit: 0.2,
        fundingWeight: 0,
        takeProfitPct: 0.03,
        stopLossPct: 0.02,
      },
    },
  },
  {
    slug: "rules-mean-reversion",
    provider: "rules",
    model: "mean-reversion-baseline",
    rule: {
      family: "mean_reversion",
      params: {
        lookback: 24,
        entry: 1.5,
        exit: 0.3,
        takeProfitPct: 0.03,
        stopLossPct: 0.02,
      },
    },
  },
]

export const DEFAULT_COMPETITION_SEATS: CompetitionSeatSpec[] = [
  ...RULE_SEATS,
  ...OPENROUTER_SEATS.map((seat) => ({
    slug: seat.slug,
    provider: "openrouter" as const,
    model: seat.model,
  })),
  DEEPSEEK_SEAT,
]

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value))
}

function finite(value: unknown, fallback: number): number {
  const number = Number(value)
  return Number.isFinite(number) ? number : fallback
}

function round(value: number, digits = 2): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

export function competitionWallet(owner: string, slug: string): string {
  const scope = owner === "platform" ? "platform" : owner.toLowerCase()
  const seed =
    scope === "platform"
      ? `protocol-bank-competition:${slug}`
      : `protocol-bank-competition:${scope}:${slug}`
  const hash = createHash("sha256").update(seed).digest("hex").slice(0, 40)
  return `0x${hash}`
}

function candidateSourceKey(owner: string, slug: string): string {
  const scope = owner === "platform" ? "platform" : owner.toLowerCase()
  return scope === "platform"
    ? `competition:${slug}`
    : `competition:${scope}:${slug}`
}

function normalizeProposal(input: unknown): {
  family: CompetitionFamily
  params: StrategyParams
  rationale: string
} | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null
  const raw = input as Record<string, unknown>
  const family = raw.family
  if (
    family !== "momentum" &&
    family !== "mean_reversion" &&
    family !== "funding_carry"
  ) {
    return null
  }

  const lookback = Math.round(clamp(finite(raw.lookback, 24), 6, 96))
  const takeProfitPct = clamp(finite(raw.takeProfitPct, 0.03), 0.01, 0.05)
  const stopLossPct = clamp(finite(raw.stopLossPct, 0.02), 0.01, 0.03)
  const rationale =
    typeof raw.rationale === "string" ? raw.rationale.trim().slice(0, 600) : ""

  if (family === "funding_carry") {
    const entry = clamp(finite(raw.entry, 0.00001), 0.000005, 0.00005)
    return {
      family,
      params: {
        lookback,
        entry,
        exit: entry * 0.5,
        takeProfitPct,
        stopLossPct,
      },
      rationale,
    }
  }

  if (family === "mean_reversion") {
    const entry = clamp(finite(raw.entry, 1.5), 0.8, 2.5)
    const exit = clamp(finite(raw.exit, 0.3), 0.1, 0.5)
    return {
      family,
      params: { lookback, entry, exit, takeProfitPct, stopLossPct },
      rationale,
    }
  }

  const entry = clamp(finite(raw.entry, 0.8), 0.3, 1.5)
  const exit = clamp(finite(raw.exit, 0.2), 0.1, 0.5)
  const fundingWeight = clamp(finite(raw.fundingWeight, 0), 0, 0.6)
  return {
    family: "momentum",
    params: {
      lookback,
      entry,
      exit,
      fundingWeight,
      takeProfitPct,
      stopLossPct,
    },
    rationale,
  }
}

/** Parse/validate a model's JSON proposal; exported for tests. */
export function parseCompetitionProposal(
  raw: string,
): { family: CompetitionFamily; params: StrategyParams; rationale: string } | null {
  const start = raw.indexOf("{")
  const end = raw.lastIndexOf("}")
  if (start < 0 || end <= start) return null
  try {
    const parsed = JSON.parse(raw.slice(start, end + 1)) as unknown
    return normalizeProposal(parsed)
  } catch {
    return null
  }
}

function fallbackProposal(spec: CompetitionSeatSpec, index: number): CompetitionProposal {
  const fallback = RULE_SEATS[index % RULE_SEATS.length]
  return {
    family: fallback.rule!.family,
    params: { ...fallback.rule!.params },
    rationale: `Fallback baseline while ${spec.model} was unavailable.`,
    provider: spec.provider,
    model: spec.model,
    source: "fallback",
  }
}

const PROMPT = [
  "BTC/ETH/SOL perpetual futures paper competition. Choose one strategy:",
  "momentum: entry 0.3-1.5, exit 0.1-0.5, fundingWeight 0-0.6.",
  "mean_reversion: entry 0.8-2.5, exit 0.1-0.5.",
  "funding_carry: entry 0.000005-0.00005, exit = entry / 2.",
  "lookback 6-96; takeProfitPct 0.01-0.05; stopLossPct 0.01-0.03.",
  "Fees are real; prefer robust low-turnover parameters.",
  "Return JSON only:",
  '{"family":"momentum|mean_reversion|funding_carry","lookback":24,"entry":1.0,"exit":0.2,"fundingWeight":0,"takeProfitPct":0.03,"stopLossPct":0.02,"rationale":"short reason"}',
].join("\n")

export async function proposeCompetitionSeat(
  spec: CompetitionSeatSpec,
  index: number,
): Promise<CompetitionProposal> {
  if (spec.rule) {
    return {
      family: spec.rule.family,
      params: { ...spec.rule.params },
      rationale: "Deterministic rule baseline.",
      provider: spec.provider,
      model: spec.model,
      source: "rule",
    }
  }

  try {
    const messages: OpenRouterMessage[] = [
      {
        role: "system",
        content:
          "You are a cautious quantitative researcher. Output strict JSON only, no text outside the JSON.",
      },
      { role: "user", content: PROMPT },
    ]
    const response =
      spec.provider === "deepseek"
        ? await callDeepSeek({ messages, maxTokens: 1500, temperature: 0.35 })
        : await callOpenRouter({
            model: spec.model,
            messages,
            maxTokens: 2000,
            temperature: 0.35,
          })
    const parsed = parseCompetitionProposal(response.content)
    if (!parsed) {
      return {
        ...fallbackProposal(spec, index),
        error: "model returned invalid JSON",
      }
    }
    return {
      ...parsed,
      provider: spec.provider,
      model: spec.model,
      source: "llm",
    }
  } catch (error) {
    return {
      ...fallbackProposal(spec, index),
      error: error instanceof Error ? error.message.slice(0, 300) : "model call failed",
    }
  }
}

async function ensureSeatResources(
  spec: CompetitionSeatSpec,
  proposal: CompetitionProposal,
  owner: string,
): Promise<{ candidateId: string; deploymentId: string; params: Record<string, unknown> }> {
  const scope = owner.toLowerCase()
  const wallet = competitionWallet(scope, spec.slug)
  const sourceKey = candidateSourceKey(scope, spec.slug)
  const label = `${spec.slug} · ${proposal.family}`
  const params = { ...proposal.params, label }

  const candidate = await prisma.strategyCandidate.upsert({
    where: { source_key: sourceKey },
    create: {
      source_key: sourceKey,
      source_type: "competition",
      source_url: "https://www.protocolbanks.com/strategies",
      name: `Competition · ${spec.slug}`,
      summary: `Paper-only model competition seat (${spec.provider}/${spec.model}). ${proposal.rationale}`,
      license: "INTERNAL",
      strategy_type: "logic",
      status: "paper",
      validation_status: "unvalidated",
      runtime_supported: true,
      tags: ["competition", spec.provider, proposal.family],
      metadata: {
        competition: true,
        seat: spec.slug,
        provider: spec.provider,
        model: spec.model,
        family: proposal.family,
        source: proposal.source,
        rationale: proposal.rationale,
      } as unknown as Prisma.InputJsonValue,
    },
    update: {
      name: `Competition · ${spec.slug}`,
      summary: `Paper-only model competition seat (${spec.provider}/${spec.model}). ${proposal.rationale}`,
      runtime_supported: true,
      tags: ["competition", spec.provider, proposal.family],
      metadata: {
        competition: true,
        seat: spec.slug,
        provider: spec.provider,
        model: spec.model,
        family: proposal.family,
        source: proposal.source,
        rationale: proposal.rationale,
      } as unknown as Prisma.InputJsonValue,
    },
  })

  await prisma.tradingAccount.upsert({
    where: { wallet_address: wallet },
    create: {
      wallet_address: wallet,
      status: "paper",
      budget_usd: 500,
    },
    update: {
      status: "paper",
      budget_usd: 500,
    },
  })

  let deployment = await prisma.strategyDeployment.findFirst({
    where: { wallet_address: wallet, status: "active", stage: "paper" },
    orderBy: { created_at: "desc" },
  })
  if (!deployment) {
    deployment = await prisma.strategyDeployment.create({
      data: {
        wallet_address: wallet,
        candidate_id: candidate.id,
        family: proposal.family,
        params: params as unknown as Prisma.InputJsonValue,
        stage: "paper",
        status: "active",
        budget_usd: 500,
        metrics: {
          note: "competition seat; paper-only; simulated fills",
        },
      },
    })
  }

  return { candidateId: candidate.id, deploymentId: deployment.id, params }
}

async function createSeat(
  spec: CompetitionSeatSpec,
  proposal: CompetitionProposal,
  owner: string,
): Promise<void> {
  const scope = owner.toLowerCase()
  const wallet = competitionWallet(scope, spec.slug)
  const resources = await ensureSeatResources(spec, proposal, scope)

  await prisma.strategyCompetitionSeat.create({
    data: {
      owner_address: scope,
      name: spec.slug,
      provider: spec.provider,
      model: spec.model,
      family: proposal.family,
      params: resources.params as unknown as Prisma.InputJsonValue,
      rationale: proposal.rationale,
      wallet_address: wallet,
      candidate_id: resources.candidateId,
      deployment_id: resources.deploymentId,
      budget_usd: 500,
      status: "active",
      promotion_status: "none",
      proposal_source: proposal.source,
      last_error: proposal.error ?? null,
      last_proposed_at: new Date(),
    },
  })
}

export async function ensureCompetitionSeats(owner = "platform"): Promise<boolean> {
  const scope = owner.toLowerCase()
  const existing = await prisma.strategyCompetitionSeat.findMany({
    where: { owner_address: scope },
  })
  const byName = new Map(existing.map((seat) => [seat.name, seat]))
  const specs = DEFAULT_COMPETITION_SEATS
  const missing = specs.filter((spec) => !byName.has(spec.slug))

  let created = false
  if (missing.length > 0) {
    const proposals = await Promise.all(
      missing.map((spec, index) => proposeCompetitionSeat(spec, index)),
    )
    for (let index = 0; index < missing.length; index += 1) {
      await createSeat(missing[index], proposals[index], scope)
      created = true
    }
  }

  // Repair active seats whose candidate/account/deployment was partially
  // removed (e.g. a failed reset) without calling the models again.
  for (const seat of existing) {
    if (seat.status !== "active") continue
    const spec: CompetitionSeatSpec =
      specs.find((item) => item.slug === seat.name) ?? {
        slug: seat.name,
        provider: seat.provider as CompetitionSeatSpec["provider"],
        model: seat.model,
      }
    const rest = { ...((seat.params ?? {}) as Record<string, unknown>) }
    delete rest.label
    const proposal: CompetitionProposal = {
      family: seat.family as CompetitionFamily,
      params: rest as unknown as StrategyParams,
      rationale: seat.rationale ?? "",
      provider: seat.provider,
      model: seat.model,
      source: seat.proposal_source as CompetitionProposal["source"],
      error: seat.last_error ?? undefined,
    }
    const resources = await ensureSeatResources(spec, proposal, scope)
    if (
      resources.candidateId !== seat.candidate_id ||
      resources.deploymentId !== seat.deployment_id
    ) {
      await prisma.strategyCompetitionSeat.update({
        where: { id: seat.id },
        data: {
          candidate_id: resources.candidateId,
          deployment_id: resources.deploymentId,
        },
      })
    }
  }

  return created
}

/** Cron entry: ensures the platform demo seats and repairs every owner's seats. */
export async function ensureAllCompetitionSeats(): Promise<boolean> {
  let created = await ensureCompetitionSeats("platform")
  const owners = await prisma.strategyCompetitionSeat.findMany({
    distinct: ["owner_address"],
    select: { owner_address: true },
  })
  for (const row of owners) {
    if (row.owner_address === "platform") continue
    created = (await ensureCompetitionSeats(row.owner_address)) || created
  }
  return created
}

function maxDrawdown(equity: Array<{ v: number }>): number {
  let peak = 0
  let worst = 0
  for (const point of equity) {
    const value = Number(point.v)
    if (!Number.isFinite(value)) continue
    if (value > peak) peak = value
    if (peak > 0) {
      worst = Math.max(worst, ((peak - value) / peak) * 100)
    }
  }
  return worst
}

export async function getCompetitionLeaderboard(owner = "platform"): Promise<{
  generatedAt: string
  feePolicy: StrategyFeePolicy
  seats: CompetitionSeatView[]
}> {
  const scope = owner.toLowerCase()
  const feePolicy = strategyFeePolicy(scope)
  const seats = await prisma.strategyCompetitionSeat.findMany({
    where: { owner_address: scope },
    orderBy: { created_at: "asc" },
  })

  const rows = await Promise.all(
    seats.map(async (seat) => {
      const [account, trades] = await Promise.all([
        prisma.tradingAccount.findUnique({ where: { wallet_address: seat.wallet_address } }),
        prisma.tradeRecord.findMany({
          where: { strategy_deployment_id: seat.deployment_id },
          select: { pnl: true, fees: true, status: true },
        }),
      ])

      const state = (account?.state_json ?? null) as Record<string, unknown> | null
      const equityRaw = state && Array.isArray(state.equity)
        ? (state.equity as Array<{ t?: string; v: number }>)
        : []
      const equity = equityRaw.length
        ? Number(equityRaw[equityRaw.length - 1].v)
        : seat.budget_usd
      const positions =
        state && Array.isArray(state.positions)
          ? (state.positions as Array<Record<string, unknown>>)
          : []
      const agent =
        state && state.agent && typeof state.agent === "object" && !Array.isArray(state.agent)
          ? (state.agent as Record<string, unknown>)
          : null
      const closed = trades.filter((trade) => trade.status === "closed")
      const open = trades.filter((trade) => trade.status === "open")
      const pnl = closed.reduce((sum, trade) => sum + (trade.pnl ?? 0), 0)
      const fees = closed.reduce((sum, trade) => sum + (trade.fees ?? 0), 0)
      const wins = closed.filter((trade) => (trade.pnl ?? 0) > 0).length
      const netPnl = pnl - fees
      const estimatedFee = estimatePerformanceFee(netPnl, feePolicy)
      const returnPct = seat.budget_usd > 0
        ? ((equity - seat.budget_usd) / seat.budget_usd) * 100
        : 0
      const dd = maxDrawdown(equityRaw)
      const positionsPnl = positions.reduce(
        (sum, position) => sum + (Number(position.pnl) || 0),
        0,
      )
      const ageMs = Date.now() - seat.created_at.getTime()
      const eligible =
        seat.status === "active" &&
        seat.promotion_status === "none" &&
        ageMs >= 7 * 86_400_000 &&
        closed.length >= 10 &&
        returnPct > 0 &&
        dd <= 10 &&
        netPnl - estimatedFee > 0

      const params = (seat.params ?? {}) as Record<string, unknown>
      return {
        id: seat.id,
        name: seat.name,
        provider: seat.provider,
        model: seat.model,
        family: seat.family,
        paramsLabel: typeof params.label === "string" ? params.label : seat.family,
        rationale: seat.rationale,
        proposalSource: seat.proposal_source,
        lastError: seat.last_error,
        walletAddress: seat.wallet_address,
        candidateId: seat.candidate_id,
        deploymentId: seat.deployment_id,
        budgetUsd: seat.budget_usd,
        status: seat.status,
        promotionStatus: seat.promotion_status,
        startedAt: seat.created_at.toISOString(),
        lastProposedAt: seat.last_proposed_at.toISOString(),
        lastTickAt: typeof agent?.lastScanAt === "string" ? agent.lastScanAt : null,
        agentStatus: typeof agent?.status === "string" ? agent.status : null,
        metrics: {
          equity: round(equity),
          returnPct: round(returnPct),
          maxDrawdownPct: round(dd),
          netPnl: round(netPnl),
          fees: round(fees),
          estimatedFee: round(estimatedFee),
          netPnlAfterFee: round(netPnl - estimatedFee),
          closedTrades: closed.length,
          openTrades: open.length,
          winRate: closed.length ? round((wins / closed.length) * 100, 1) : 0,
          positions: positions.length,
          openPositionsPnl: round(positionsPnl),
          trades: trades.length,
        },
        eligible,
        rank: 0,
      }
    }),
  )

  rows.sort((a, b) => b.metrics.returnPct - a.metrics.returnPct)
  rows.forEach((row, index) => {
    row.rank = index + 1
  })

  return { generatedAt: new Date().toISOString(), feePolicy, seats: rows }
}

export async function promoteCompetitionSeat(
  seatId: string,
  owner: string,
): Promise<CompetitionSeatView> {
  const leaderboard = await getCompetitionLeaderboard(owner)
  const seat = leaderboard.seats.find((item) => item.id === seatId)
  if (!seat) throw new Error("Competition seat not found")
  if (seat.promotionStatus === "promoted") return seat
  if (!seat.eligible) {
    throw new Error(
      "Seat is not eligible yet: needs 7+ days, 10+ closed trades, positive net PnL, and max drawdown <= 10%.",
    )
  }

  await prisma.strategyCompetitionSeat.update({
    where: { id: seatId },
    data: { promotion_status: "promoted" },
  })
  await prisma.strategyCandidate.update({
    where: { id: seat.candidateId },
    data: { status: "screened" },
  })

  const refreshed = await getCompetitionLeaderboard(owner)
  return refreshed.seats.find((item) => item.id === seatId)!
}

export async function setCompetitionSeatPaused(
  owner: string,
  slug: string,
  paused: boolean,
): Promise<CompetitionSeatView> {
  const scope = owner.toLowerCase()
  const seat = await prisma.strategyCompetitionSeat.findFirst({
    where: { owner_address: scope, name: slug },
    select: { id: true, deployment_id: true },
  })
  if (!seat) throw new Error("Competition seat not found")
  const next = paused ? "paused" : "active"
  await prisma.strategyCompetitionSeat.update({
    where: { id: seat.id },
    data: { status: next },
  })
  await prisma.strategyDeployment.updateMany({
    where: { id: seat.deployment_id },
    data: { status: next },
  })
  const refreshed = await getCompetitionLeaderboard(scope)
  return refreshed.seats.find((item) => item.id === seat.id)!
}
