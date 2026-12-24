/**
 * Manual-approval small live pilot path.
 *
 * This is intentionally narrow: operators must explicitly confirm risk, the
 * wallet must be a live approved account with no open positions, the budget is
 * capped, and unvalidated candidates are only accepted if they have passed the
 * paper promotion gate (seat promoted + candidate screened). No background job
 * can create a live pilot; auto-live remains off.
 */
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { invalidateAgentForWallet } from "@/lib/trading/agent"
import { RUNTIME_FAMILIES } from "@/lib/trading/deployment-runtime"
import type { RuntimeFamily } from "@/lib/trading/strategy-runtime"
import { getActiveDeployment } from "./deployments"
import type { StrategyDeploymentView } from "./types"

export const DEFAULT_LIVE_PILOT_MAX_USD = 10

export class LivePilotError extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.name = "LivePilotError"
    this.status = status
  }
}

export function livePilotMaxUsd(): number {
  const raw = Number(process.env.LIVE_PILOT_MAX_USD ?? DEFAULT_LIVE_PILOT_MAX_USD)
  if (!Number.isFinite(raw) || raw <= 0) return DEFAULT_LIVE_PILOT_MAX_USD
  return Math.min(25, Math.max(1, raw))
}

export interface CreateLivePilotInput {
  walletAddress: string
  candidateId: string
  budgetUsd: number
  confirmRisk: boolean
  operatorNote?: string
}

export interface LivePilotPreview {
  walletAddress: string
  candidateId: string
  candidateName: string
  validationStatus: string
  fundedVia: "validated" | "paper_gate_waiver"
  maxBudgetUsd: number
  accountLive: boolean
  agentApproved: boolean
  openPositions: number | null
}

function openPositionCount(state: unknown): number | null {
  if (!state || typeof state !== "object" || Array.isArray(state)) return null
  const positions = (state as Record<string, unknown>).positions
  if (!Array.isArray(positions)) return null
  return positions.length
}

async function resolvePilotCandidate(candidateId: string) {
  const candidate = await prisma.strategyCandidate.findUnique({
    where: { id: candidateId },
    select: {
      id: true,
      name: true,
      status: true,
      strategy_type: true,
      runtime_supported: true,
      validation_status: true,
    },
  })
  if (!candidate) throw new LivePilotError("Strategy candidate not found", 404)
  if (!candidate.runtime_supported || candidate.strategy_type !== "logic") {
    throw new LivePilotError("Strategy runtime is not supported for live pilot")
  }

  const seat = await prisma.strategyCompetitionSeat.findFirst({
    where: { candidate_id: candidateId },
    orderBy: { created_at: "desc" },
    select: { params: true, family: true, promotion_status: true, status: true, name: true },
  })

  const validated = ["provisional", "validated"].includes(candidate.validation_status)
  const paperGatePassed =
    candidate.status === "screened" &&
    seat?.promotion_status === "promoted" &&
    seat.status === "active"
  if (!validated && !paperGatePassed) {
    throw new LivePilotError(
      "Candidate is not eligible for live pilot: needs provisional/validated status, or screened + promoted paper seat",
    )
  }

  let params: Prisma.InputJsonValue | undefined
  let family = seat?.family
  if (seat?.params) {
    params = seat.params as Prisma.InputJsonValue
  } else {
    const evaluation = await prisma.strategyEvaluation.findFirst({
      where: { candidate_id: candidateId, window_label: "full", passed: true },
      orderBy: { score: "desc" },
      select: { family: true, params: true },
    })
    if (evaluation?.params) {
      params = evaluation.params as Prisma.InputJsonValue
      family = family ?? evaluation.family
    }
  }
  if (!params || !family) throw new LivePilotError("No runtime parameters/family found for candidate")
  if (!RUNTIME_FAMILIES.includes(family as RuntimeFamily)) {
    throw new LivePilotError(
      `Strategy family "${family}" is not wired into the live runtime; live pilot refused`,
    )
  }

  return {
    candidate,
    seat,
    params,
    family,
    fundedVia: validated ? ("validated" as const) : ("paper_gate_waiver" as const),
  }
}

async function requireLiveFlatAccount(walletAddress: string) {
  const wallet = walletAddress.toLowerCase()
  const account = await prisma.tradingAccount.findUnique({
    where: { wallet_address: wallet },
    select: { status: true, agent_approved: true, state_json: true },
  })
  if (!account || account.status !== "live" || !account.agent_approved) {
    throw new LivePilotError("Wallet must be an approved live trading account")
  }
  const openPositions = openPositionCount(account.state_json)
  if (openPositions === null) {
    throw new LivePilotError(
      "Account state is missing or malformed; cannot verify the account is flat",
    )
  }
  if (openPositions > 0) {
    throw new LivePilotError(
      `Account has ${openPositions} open position(s); close them before switching to a live pilot`,
    )
  }
  const state = account.state_json as Record<string, unknown> | null
  if (state?.pendingTrade) {
    throw new LivePilotError("Account has a pending trade; resolve it before starting a live pilot")
  }
  return { account, openPositions: 0 }
}

export async function previewLivePilot(
  walletAddress: string,
  candidateId: string,
): Promise<LivePilotPreview> {
  const wallet = walletAddress.toLowerCase()
  const { candidate, fundedVia } = await resolvePilotCandidate(candidateId)
  const account = await prisma.tradingAccount.findUnique({
    where: { wallet_address: wallet },
    select: { status: true, agent_approved: true, state_json: true },
  })
  return {
    walletAddress: wallet,
    candidateId,
    candidateName: candidate.name,
    validationStatus: candidate.validation_status,
    fundedVia,
    maxBudgetUsd: livePilotMaxUsd(),
    accountLive: Boolean(account && account.status === "live" && account.agent_approved),
    agentApproved: Boolean(account?.agent_approved),
    openPositions: openPositionCount(account?.state_json),
  }
}

export async function createLivePilotDeployment(
  input: CreateLivePilotInput,
): Promise<StrategyDeploymentView> {
  if (!input.confirmRisk) {
    throw new LivePilotError("Explicit confirmRisk=true is required for a live pilot")
  }
  const wallet = input.walletAddress.toLowerCase()
  const maxBudget = livePilotMaxUsd()
  if (!Number.isFinite(input.budgetUsd) || input.budgetUsd <= 0) {
    throw new LivePilotError("budgetUsd must be positive")
  }
  if (input.budgetUsd > maxBudget) {
    throw new LivePilotError(`Live pilot budget is capped at $${maxBudget}`)
  }

  const existing = await prisma.strategyDeployment.findFirst({
    where: { wallet_address: wallet, status: "active" },
    orderBy: { created_at: "desc" },
    select: { id: true, candidate_id: true, stage: true },
  })
  if (existing) {
    if (existing.stage === "live" && existing.candidate_id === input.candidateId) {
      const active = await getActiveDeployment(wallet)
      if (active) return active
    }
    throw new LivePilotError("Wallet already has an active strategy deployment; stop it first")
  }

  await requireLiveFlatAccount(wallet)
  const { params, family, fundedVia } = await resolvePilotCandidate(input.candidateId)

  await prisma.strategyDeployment.create({
    data: {
      wallet_address: wallet,
      candidate_id: input.candidateId,
      family,
      params,
      stage: "live",
      status: "active",
      budget_usd: input.budgetUsd,
      started_at: new Date(),
      metrics: {
        note: "manual live pilot; auto-live off; budget cap enforced",
        fundedVia,
        operatorNote: input.operatorNote ?? null,
      },
    },
  })

  invalidateAgentForWallet(wallet)
  const active = await getActiveDeployment(wallet)
  if (!active) throw new LivePilotError("Live pilot deployment was created but could not be read back", 500)
  return active
}
