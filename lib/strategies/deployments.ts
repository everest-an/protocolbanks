import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { invalidateAgentForWallet } from "@/lib/trading/agent"
import type { StrategyDeploymentView } from "./types"

function paramsLabel(params: unknown, family: string): string {
  if (params && typeof params === "object" && !Array.isArray(params)) {
    const label = (params as Record<string, unknown>).label
    if (typeof label === "string" && label.trim()) return label
  }
  return family
}

async function metricsFor(
  deploymentId: string,
  walletAddress: string,
  budgetUsd: number,
  startedAt: Date,
): Promise<StrategyDeploymentView["metrics"]> {
  const [closed, open, account] = await Promise.all([
    prisma.tradeRecord.findMany({
      where: {
        strategy_deployment_id: deploymentId,
        wallet_address: walletAddress,
        status: "closed",
        opened_at: { gte: startedAt },
      },
      select: { pnl: true },
    }),
    prisma.tradeRecord.count({
      where: {
        strategy_deployment_id: deploymentId,
        wallet_address: walletAddress,
        status: "open",
        opened_at: { gte: startedAt },
      },
    }),
    prisma.tradingAccount.findUnique({
      where: { wallet_address: walletAddress },
      select: { state_json: true },
    }),
  ])

  const state = account?.state_json as
    | { account?: { totalEquity?: number } }
    | null
    | undefined
  const equity = Number(state?.account?.totalEquity ?? budgetUsd)
  const realizedPnl = closed.reduce((sum, trade) => sum + (trade.pnl ?? 0), 0)
  const wins = closed.filter((trade) => (trade.pnl ?? 0) > 0).length

  return {
    trades: closed.length + open,
    closedTrades: closed.length,
    winRate: closed.length ? Number(((wins / closed.length) * 100).toFixed(1)) : 0,
    realizedPnl: Number(realizedPnl.toFixed(2)),
    equity: Number(equity.toFixed(2)),
    returnPct: budgetUsd > 0 ? Number((((equity - budgetUsd) / budgetUsd) * 100).toFixed(2)) : 0,
  }
}

export async function getActiveDeployment(
  walletAddress: string,
): Promise<StrategyDeploymentView | null> {
  const wallet = walletAddress.toLowerCase()
  const deployment = await prisma.strategyDeployment.findFirst({
    where: { wallet_address: wallet, status: "active" },
    orderBy: { created_at: "desc" },
    include: { candidate: { select: { name: true, validation_status: true } } },
  })
  if (!deployment) return null

  return {
    id: deployment.id,
    candidateId: deployment.candidate_id,
    candidateName: deployment.candidate.name,
    family: deployment.family,
    paramsLabel: paramsLabel(deployment.params, deployment.family),
    validationStatus: deployment.candidate
      .validation_status as StrategyDeploymentView["validationStatus"],
    stage: deployment.stage as StrategyDeploymentView["stage"],
    status: deployment.status as StrategyDeploymentView["status"],
    budgetUsd: deployment.budget_usd,
    startedAt: deployment.started_at.toISOString(),
    endedAt: deployment.ended_at?.toISOString() ?? null,
    metrics: await metricsFor(
      deployment.id,
      wallet,
      deployment.budget_usd,
      deployment.started_at,
    ),
  }
}

export async function deployStrategy(
  walletAddress: string,
  candidateId: string,
): Promise<StrategyDeploymentView> {
  const wallet = walletAddress.toLowerCase()
  const candidate = await prisma.strategyCandidate.findUnique({
    where: { id: candidateId },
    select: {
      id: true,
      name: true,
      status: true,
      strategy_type: true,
      validation_status: true,
      runtime_supported: true,
    },
  })
  if (!candidate) throw new Error("Strategy not found")
  if (!candidate.runtime_supported) {
    throw new Error("This cross-sectional strategy is validation-only; the runtime is not wired yet")
  }
  if (candidate.status !== "screened") {
    throw new Error("Only a screened strategy can be deployed to paper")
  }
  if (!["provisional", "validated"].includes(candidate.validation_status)) {
    throw new Error("Strategy has not passed validation; paper deployment is blocked")
  }
  if (candidate.strategy_type !== "logic") {
    throw new Error("Code strategies cannot be deployed until the isolated worker exists")
  }

  const evaluation = await prisma.strategyEvaluation.findFirst({
    where: { candidate_id: candidateId, window_label: "full", passed: true },
    orderBy: { score: "desc" },
    select: { family: true, params: true },
  })
  if (!evaluation) throw new Error("This strategy has no passing evaluation")

  const account = await prisma.tradingAccount.findUnique({
    where: { wallet_address: wallet },
    select: { status: true, budget_usd: true },
  })
  if (account?.status === "live") {
    throw new Error("Stop live trading before deploying a paper strategy")
  }

  await prisma.strategyDeployment.updateMany({
    where: { wallet_address: wallet, status: "active" },
    data: { status: "ended", ended_at: new Date() },
  })

  const budgetUsd = Math.min(500, Math.max(100, account?.budget_usd ?? 500))
  await prisma.strategyDeployment.create({
    data: {
      wallet_address: wallet,
      candidate_id: candidateId,
      family: evaluation.family,
      params: evaluation.params as Prisma.InputJsonValue,
      stage: "paper",
      status: "active",
      budget_usd: budgetUsd,
      metrics: {
        note: "paper deployment; real market data, simulated fills",
      },
    },
  })

  // A new deployment starts from a clean paper ledger. Close any dangling
  // paper positions from the previous deployment before resetting the state.
  await prisma.tradeRecord.updateMany({
    where: { wallet_address: wallet, mode: "paper", status: "open" },
    data: { status: "closed", closed_at: new Date() },
  })

  await prisma.tradingAccount.upsert({
    where: { wallet_address: wallet },
    create: { wallet_address: wallet, status: "paper" },
    update: { status: "paper", state_json: Prisma.DbNull },
  })

  invalidateAgentForWallet(wallet)

  const active = await getActiveDeployment(wallet)
  if (!active) throw new Error("Deployment was created but could not be read back")
  return active
}

export async function endDeployment(
  walletAddress: string,
  deploymentId: string,
): Promise<boolean> {
  const wallet = walletAddress.toLowerCase()
  const deployment = await prisma.strategyDeployment.findFirst({
    where: { id: deploymentId, wallet_address: wallet, status: "active" },
    select: { id: true },
  })
  if (!deployment) return false

  await prisma.strategyDeployment.update({
    where: { id: deploymentId },
    data: { status: "ended", ended_at: new Date() },
  })

  // Keep the paper ledger but stop new entries; existing positions are managed
  // by the agent's exits.
  const account = await prisma.tradingAccount.findUnique({
    where: { wallet_address: wallet },
    select: { state_json: true },
  })
  const state = account?.state_json
  if (state && typeof state === "object" && !Array.isArray(state)) {
    const next = { ...(state as Record<string, unknown>) }
    const agent = next.agent
    if (agent && typeof agent === "object" && !Array.isArray(agent)) {
      next.agent = { ...(agent as Record<string, unknown>), status: "paused" }
    }
    await prisma.tradingAccount.update({
      where: { wallet_address: wallet },
      data: { state_json: next as unknown as Prisma.InputJsonValue },
    })
  }

  invalidateAgentForWallet(wallet)
  return true
}
