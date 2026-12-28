"use client"

import { useCallback, useEffect, useState } from "react"
import {
  ArrowUpRight,
  FlaskConical,
  Github,
  Link2,
  Loader2,
  Play,
  Plus,
  Radar,
  ShieldCheck,
  Sparkles,
  Trophy,
} from "lucide-react"
import { toast } from "sonner"
import { useUnifiedWallet } from "@/hooks/use-unified-wallet"
import { createAuthenticatedFetch } from "@/lib/authenticated-fetch"
import { ensureSiweToken } from "@/lib/auth/siwe-client"
import type {
  StrategyCatalog,
  StrategyCandidateView,
  StrategyDeploymentView,
  StrategyStatus,
  TournamentLeaderboard,
} from "@/lib/strategies/types"
import {
  GlassCard,
  GlassCardContent,
  GlassCardDescription,
  GlassCardHeader,
  GlassCardTitle,
} from "@/components/ui/glass-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { TraderWatch } from "@/components/trader-watch"
import { RegimePanel } from "@/components/regime-panel"
import { CompetitionPanel } from "@/components/competition-panel"
import { StrategyDefinitionsPanel } from "@/components/strategy-definitions-panel"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

interface TradingOverview {
  mode: "paper" | "live"
  agent: { strategy: string; status: string }
  account: {
    allTimePnl: number
    todayPnl: number
    budget: number
  }
}

const STAGES: Array<{ value: "all" | StrategyStatus; label: string }> = [
  { value: "all", label: "All" },
  { value: "discovered", label: "Discovered" },
  { value: "screened", label: "Screened" },
  { value: "paper", label: "Paper" },
  { value: "shadow", label: "Shadow" },
  { value: "live", label: "Live" },
]

const STATUS_STYLE: Record<string, string> = {
  discovered: "border-border text-muted-foreground",
  screened: "border-blue-500/40 text-blue-500",
  paper: "border-violet-500/40 text-violet-500",
  shadow: "border-amber-500/40 text-amber-500",
  live: "border-emerald-500/40 text-emerald-500",
  rejected: "border-red-500/40 text-red-500",
  archived: "border-border text-muted-foreground",
}

const VALIDATION_STYLE: Record<string, string> = {
  validated: "border-emerald-500/40 text-emerald-500",
  provisional: "border-amber-500/40 text-amber-500",
  failed: "border-red-500/40 text-red-500",
  unvalidated: "border-border text-muted-foreground",
}

const fmtUsd = (value: number, digits = 2) =>
  value.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits })

function sourceIcon(sourceType: StrategyCandidateView["sourceType"]) {
  if (sourceType === "github") return <Github className="h-3.5 w-3.5" />
  if (sourceType === "competition") return <Trophy className="h-3.5 w-3.5" />
  return <Link2 className="h-3.5 w-3.5" />
}

export default function StrategyLabPage() {
  const { address, isConnected, connectWallet, isConnecting, signMessage } = useUnifiedWallet()
  const [catalog, setCatalog] = useState<StrategyCatalog | null>(null)
  const [overview, setOverview] = useState<TradingOverview | null>(null)
  const [tournament, setTournament] = useState<TournamentLeaderboard | null>(null)
  const [runningTournament, setRunningTournament] = useState(false)
  const [runningValidation, setRunningValidation] = useState(false)
  const [runningValidation1h, setRunningValidation1h] = useState(false)
  const [deployment, setDeployment] = useState<StrategyDeploymentView | null>(null)
  const [deployingId, setDeployingId] = useState<string | null>(null)
  const [stage, setStage] = useState<"all" | StrategyStatus>("all")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [needsAuth, setNeedsAuth] = useState(false)
  const [authLoading, setAuthLoading] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [url, setUrl] = useState("")
  const [name, setName] = useState("")
  const [notes, setNotes] = useState("")
  const [strategyType, setStrategyType] = useState<"code" | "logic">("logic")

  const load = useCallback(async () => {
    if (!address) return
    setLoading(true)
    setError(null)
    try {
      const authFetch = createAuthenticatedFetch(address)
      const query = stage === "all" ? "?limit=100" : `?status=${stage}&limit=100`
      const [catalogResponse, overviewResponse, tournamentResponse, deploymentResponse] =
        await Promise.all([
          authFetch(`/api/strategies${query}`),
          authFetch(`/api/trading/overview?wallet=${address}`).catch(() => null),
          authFetch("/api/strategies/tournament").catch(() => null),
          authFetch("/api/strategies/deployments").catch(() => null),
        ])
      if (catalogResponse.status === 401) {
        setCatalog(null)
        setNeedsAuth(true)
        setError(null)
        return
      }
      const body = await catalogResponse.json().catch(() => ({}))
      if (!catalogResponse.ok) throw new Error(body?.error || `HTTP ${catalogResponse.status}`)
      setNeedsAuth(false)
      setCatalog(body as StrategyCatalog)
      if (overviewResponse?.ok) {
        setOverview((await overviewResponse.json()) as TradingOverview)
      }
      if (tournamentResponse?.ok) {
        setTournament((await tournamentResponse.json()) as TournamentLeaderboard)
      }
      if (deploymentResponse?.ok) {
        const body = (await deploymentResponse.json()) as {
          active: StrategyDeploymentView | null
        }
        setDeployment(body.active)
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load the strategy catalog.")
    } finally {
      setLoading(false)
    }
  }, [address, stage])

  useEffect(() => {
    void load()
  }, [load])

  const handleSignIn = async () => {
    if (!address || !signMessage) return
    setAuthLoading(true)
    try {
      await ensureSiweToken(address, signMessage)
      setNeedsAuth(false)
      await load()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Sign-in failed.")
    } finally {
      setAuthLoading(false)
    }
  }

  const runTournament = async () => {
    if (!address) return
    setRunningTournament(true)
    try {
      const authFetch = createAuthenticatedFetch(address)
      const response = await authFetch("/api/strategies/tournament", { method: "POST" })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body?.error || `HTTP ${response.status}`)
      if (body.leaderboard) setTournament(body.leaderboard as TournamentLeaderboard)
      toast.success(
        `Tournament finished: ${body.passed ?? 0} passing variants across ${body.variants ?? 0} entries`,
      )
      await load()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Tournament failed.")
    } finally {
      setRunningTournament(false)
    }
  }

  const runValidation = async () => {
    if (!address) return
    setRunningValidation(true)
    try {
      const authFetch = createAuthenticatedFetch(address)
      const response = await authFetch("/api/strategies/validation-v2", { method: "POST" })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body?.error || `HTTP ${response.status}`)
      const families = Array.isArray(body.families) ? body.families : []
      toast.success(
        families.length
          ? families
              .map((family: { family: string; validationStatus: string }) =>
                `${family.family}: ${family.validationStatus}`,
              )
              .join(" · ")
          : "v2 validation finished",
      )
      await load()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "v2 validation failed.")
    } finally {
      setRunningValidation(false)
    }
  }

  const runValidation1h = async () => {
    if (!address) return
    setRunningValidation1h(true)
    try {
      const authFetch = createAuthenticatedFetch(address)
      const response = await authFetch("/api/strategies/validation-1h", { method: "POST" })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body?.error || `HTTP ${response.status}`)
      const families = Array.isArray(body.families) ? body.families : []
      toast.success(
        families.length
          ? families
              .map((family: { family: string; validationStatus: string }) =>
                `${family.family}: ${family.validationStatus}`,
              )
              .join(" · ")
          : "1h validation finished",
      )
      await load()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "1h validation failed.")
    } finally {
      setRunningValidation1h(false)
    }
  }

  const deployPaper = async (candidateId: string) => {
    if (!address) return
    setDeployingId(candidateId)
    try {
      const authFetch = createAuthenticatedFetch(address)
      const response = await authFetch("/api/strategies/deployments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateId }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body?.error || `HTTP ${response.status}`)
      toast.success("Paper deployment started — the agent is now running this variant")
      await load()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Could not deploy the strategy.")
    } finally {
      setDeployingId(null)
    }
  }

  const stopPaper = async () => {
    if (!address || !deployment) return
    setDeployingId(deployment.candidateId)
    try {
      const authFetch = createAuthenticatedFetch(address)
      const response = await authFetch("/api/strategies/deployments/stop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: deployment.id }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body?.error || `HTTP ${response.status}`)
      toast.success("Paper deployment stopped; new entries are paused")
      await load()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Could not stop the deployment.")
    } finally {
      setDeployingId(null)
    }
  }

  const submit = async () => {
    if (!address) return
    setSubmitting(true)
    try {
      const authFetch = createAuthenticatedFetch(address)
      const response = await authFetch("/api/strategies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url,
          name: name || undefined,
          notes: notes || undefined,
          strategyType,
        }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body?.error || `HTTP ${response.status}`)
      toast.success(body.duplicate ? "Already in the catalog" : "Strategy added to the catalog")
      setDialogOpen(false)
      setUrl("")
      setName("")
      setNotes("")
      await load()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Could not submit the strategy.")
    } finally {
      setSubmitting(false)
    }
  }

  if (!isConnected) {
    return (
      <div className="container mx-auto px-4 py-16">
        <GlassCard className="mx-auto max-w-lg">
          <GlassCardHeader>
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-primary/10 p-3">
                <FlaskConical className="h-6 w-6 text-primary" />
              </div>
              <div>
                <GlassCardTitle>Strategy Lab</GlassCardTitle>
                <GlassCardDescription>
                  Connect your wallet to see your current strategy and the discovery catalog.
                </GlassCardDescription>
              </div>
            </div>
          </GlassCardHeader>
          <GlassCardContent>
            <Button onClick={() => void connectWallet()} disabled={isConnecting}>
              {isConnecting ? "Connecting…" : "Connect Wallet"}
            </Button>
          </GlassCardContent>
        </GlassCard>
      </div>
    )
  }

  if (needsAuth) {
    return (
      <div className="container mx-auto px-4 py-16">
        <GlassCard className="mx-auto max-w-lg">
          <GlassCardHeader>
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-primary/10 p-3">
                <FlaskConical className="h-6 w-6 text-primary" />
              </div>
              <div>
                <GlassCardTitle>Sign in to open Strategy Lab</GlassCardTitle>
                <GlassCardDescription>
                  Your wallet is connected. Signing is free, does not move funds, and only
                  authenticates the catalog request.
                </GlassCardDescription>
              </div>
            </div>
          </GlassCardHeader>
          <GlassCardContent>
            <Button onClick={() => void handleSignIn()} disabled={authLoading}>
              {authLoading ? "Waiting for signature…" : "Sign in"}
            </Button>
          </GlassCardContent>
        </GlassCard>
      </div>
    )
  }

  const counts = catalog?.counts
  const stagePriority: Record<string, number> = {
    screened: 0,
    paper: 1,
    shadow: 2,
    live: 3,
    discovered: 4,
    rejected: 5,
    archived: 6,
  }
  const candidates = [...(catalog?.candidates ?? [])].sort(
    (a, b) => (stagePriority[a.status] ?? 9) - (stagePriority[b.status] ?? 9),
  )
  const pnl = overview?.account.allTimePnl ?? 0

  return (
    <div className="container mx-auto space-y-6 px-4 py-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2">
            <h1 className="text-3xl font-bold tracking-tight">Strategy Lab</h1>
            <Badge variant="outline">Discovery only</Badge>
          </div>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Find strategies across GitHub and submitted links, then screen and race them.
            Discovery never clones code; a strategy must pass the isolated worker, tournament
            and shadow stages before it can trade.
          </p>
        </div>
        <Button className="gap-2" onClick={() => setDialogOpen(true)}>
          <Plus className="h-4 w-4" />
          Submit a strategy
        </Button>
      </div>

      <GlassCard className="border-primary/20 bg-gradient-to-br from-primary/10 via-background to-background">
        <GlassCardContent className="pt-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Current strategy</p>
              <p className="mt-1 text-xl font-semibold">
                {overview?.agent.strategy ?? "Momentum + Funding Carry"}
              </p>
              <div className="mt-2 flex items-center gap-2">
                <Badge variant="secondary">{overview?.mode === "live" ? "Live" : "Paper"}</Badge>
                <span className="text-xs text-muted-foreground">
                  Budget ${fmtUsd(overview?.account.budget ?? 500, 0)}
                </span>
              </div>
            </div>
            <div className="flex gap-8">
              <div>
                <p className="text-xs text-muted-foreground">All-time PnL</p>
                <p className={`text-xl font-semibold tabular-nums ${pnl >= 0 ? "text-emerald-500" : "text-red-500"}`}>
                  {pnl >= 0 ? "+" : "-"}${fmtUsd(Math.abs(pnl))}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Today</p>
                <p className={`text-xl font-semibold tabular-nums ${(overview?.account.todayPnl ?? 0) >= 0 ? "text-emerald-500" : "text-red-500"}`}>
                  {(overview?.account.todayPnl ?? 0) >= 0 ? "+" : "-"}$
                  {fmtUsd(Math.abs(overview?.account.todayPnl ?? 0))}
                </p>
              </div>
            </div>
          </div>
        </GlassCardContent>
      </GlassCard>

      {deployment && (
        <GlassCard className="border-violet-500/20">
          <GlassCardContent className="pt-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="border-violet-500/40 text-violet-500">
                    Paper deployment
                  </Badge>
                  {deployment.definitionId && (
                    <Badge variant="outline">
                      Definition v{deployment.definitionVersion ?? 1}
                    </Badge>
                  )}
                  <Badge
                    variant="outline"
                    className={VALIDATION_STYLE[deployment.validationStatus] ?? ""}
                  >
                    {deployment.validationStatus === "validated"
                      ? "v2 validated"
                      : deployment.validationStatus === "provisional"
                        ? "v1 provisional"
                        : deployment.validationStatus}
                  </Badge>
                  <span className="text-sm font-semibold">{deployment.candidateName}</span>
                  <span className="text-xs text-muted-foreground">{deployment.paramsLabel}</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Started {new Date(deployment.startedAt).toLocaleString()} · budget $
                  {fmtUsd(deployment.budgetUsd, 0)} · {deployment.metrics.trades} trades
                </p>
              </div>
              <div className="flex items-center gap-6">
                <div>
                  <p className="text-xs text-muted-foreground">Equity</p>
                  <p className="font-semibold tabular-nums">${fmtUsd(deployment.metrics.equity)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Return</p>
                  <p
                    className={`font-semibold tabular-nums ${
                      deployment.metrics.returnPct >= 0 ? "text-emerald-500" : "text-red-500"
                    }`}
                  >
                    {deployment.metrics.returnPct >= 0 ? "+" : ""}
                    {deployment.metrics.returnPct.toFixed(2)}%
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void stopPaper()}
                  disabled={deployingId === deployment.candidateId}
                >
                  Stop paper
                </Button>
              </div>
            </div>
          </GlassCardContent>
        </GlassCard>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { key: "discovered", label: "Discovered", icon: Radar },
          { key: "screened", label: "Screened", icon: ShieldCheck },
          { key: "paper", label: "Paper", icon: FlaskConical },
          { key: "shadow", label: "Shadow", icon: Sparkles },
          { key: "live", label: "Live", icon: ArrowUpRight },
        ].map(({ key, label, icon: Icon }) => (
          <GlassCard key={key}>
            <GlassCardContent className="pt-4">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Icon className="h-4 w-4 text-primary" />
                {label}
              </div>
              <p className="mt-2 text-2xl font-semibold tabular-nums">
                {counts?.[key as keyof typeof counts] ?? 0}
              </p>
            </GlassCardContent>
          </GlassCard>
        ))}
      </div>

      <GlassCard>
        <GlassCardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <GlassCardTitle className="text-lg">Tournament leaderboard</GlassCardTitle>
              <GlassCardDescription>
                90 days · BTC / ETH / SOL · fees + slippage · three market windows
              </GlassCardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {tournament?.generatedAt && (
                <span className="text-xs text-muted-foreground">
                  Last run {new Date(tournament.generatedAt).toLocaleString()}
                </span>
              )}
              <Button
                size="sm"
                variant="outline"
                className="gap-2"
                onClick={() => void runValidation()}
                disabled={runningValidation}
              >
                {runningValidation ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                {runningValidation ? "Validating…" : "Run v2 validation"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="gap-2"
                onClick={() => void runValidation1h()}
                disabled={runningValidation1h}
              >
                {runningValidation1h ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Radar className="h-4 w-4" />
                )}
                {runningValidation1h ? "Checking…" : "1h check"}
              </Button>
              <Button
                size="sm"
                className="gap-2"
                onClick={() => void runTournament()}
                disabled={runningTournament}
              >
                {runningTournament ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
                {runningTournament ? "Running…" : "Run tournament"}
              </Button>
            </div>
          </div>
        </GlassCardHeader>
        <GlassCardContent>
          {tournament && tournament.rows.length > 0 ? (
            <div className="space-y-2">
              {tournament.rows.slice(0, 8).map((row) => (
                <div
                  key={row.id}
                  className="flex flex-col gap-2 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">{row.paramsLabel}</span>
                      <Badge
                        variant="outline"
                        className={row.passed ? "border-emerald-500/40 text-emerald-500" : "border-amber-500/40 text-amber-500"}
                      >
                        {row.passed ? "Passed" : "Watch"}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {row.candidateName} · {row.trades} trades · windows{" "}
                      {row.windowReturns.map((value) => `${value >= 0 ? "+" : ""}${value.toFixed(1)}%`).join(" / ")}
                    </p>
                  </div>
                  <div className="grid grid-cols-4 gap-4 text-xs sm:gap-6">
                    <div>
                      <p className="text-muted-foreground">90d</p>
                      <p className={`font-medium tabular-nums ${row.returnPct >= 0 ? "text-emerald-500" : "text-red-500"}`}>
                        {row.returnPct >= 0 ? "+" : ""}
                        {row.returnPct.toFixed(2)}%
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Max DD</p>
                      <p className="font-medium tabular-nums">{row.maxDrawdownPct.toFixed(1)}%</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Sharpe</p>
                      <p className="font-medium tabular-nums">{row.sharpe.toFixed(2)}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Win</p>
                      <p className="font-medium tabular-nums">{row.winRate.toFixed(0)}%</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-4 text-sm text-muted-foreground">
              No tournament yet. Run the first one to score 29 safe variants on 90 days of
              BTC / ETH / SOL data.
            </p>
          )}
        </GlassCardContent>
      </GlassCard>

      {address ? (
        <StrategyDefinitionsPanel
          address={address}
          activeDeployment={deployment}
          onDeploymentChange={load}
        />
      ) : null}

      <CompetitionPanel />

      <TraderWatch />

      <RegimePanel />

      <div className="flex flex-wrap items-center gap-2">
        {STAGES.map((item) => (
          <Button
            key={item.value}
            size="sm"
            variant={stage === item.value ? "default" : "outline"}
            onClick={() => setStage(item.value)}
          >
            {item.label}
          </Button>
        ))}
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
          {error}
        </div>
      )}

      {loading && !catalog ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-24 w-full" />
          ))}
        </div>
      ) : candidates.length === 0 ? (
        <GlassCard className="border-dashed">
          <GlassCardContent className="flex flex-col items-center justify-center py-14 text-center">
            <div className="mb-4 rounded-full bg-primary/10 p-4">
              <Radar className="h-8 w-8 text-primary" />
            </div>
            <h3 className="text-lg font-semibold">No strategies in this stage yet</h3>
            <p className="mt-2 max-w-md text-sm text-muted-foreground">
              The discovery cron runs every six hours. You can also submit a GitHub repository,
              an X/Twitter thread, or an article describing a strategy.
            </p>
            <Button className="mt-5 gap-2" onClick={() => setDialogOpen(true)}>
              <Plus className="h-4 w-4" />
              Submit a strategy
            </Button>
          </GlassCardContent>
        </GlassCard>
      ) : (
        <div className="space-y-3">
          {candidates.map((candidate) => (
            <GlassCard key={candidate.id}>
              <GlassCardContent className="pt-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{candidate.name}</span>
                      <Badge variant="outline" className={STATUS_STYLE[candidate.status] ?? ""}>
                        {candidate.status}
                      </Badge>
                      <Badge variant="secondary">{candidate.strategyType}</Badge>
                      <Badge
                        variant="outline"
                        className={VALIDATION_STYLE[candidate.validationStatus] ?? ""}
                      >
                        {candidate.validationStatus === "validated"
                          ? "v2 validated"
                          : candidate.validationStatus === "provisional"
                            ? "v1 provisional"
                            : candidate.validationStatus}
                      </Badge>
                      {(() => {
                        const exact = candidate.validationSummary?.exact1h as
                          | { validationStatus?: string }
                          | undefined
                        return exact?.validationStatus ? (
                          <Badge
                            variant="outline"
                            className={VALIDATION_STYLE[exact.validationStatus] ?? ""}
                          >
                            1h {exact.validationStatus}
                          </Badge>
                        ) : null
                      })()}
                    </div>
                    {candidate.validationStatus === "provisional" && (
                      <p className="mt-1 text-xs text-amber-500">
                        Provisional: one 90-day screen, no walk-forward. Paper only.
                      </p>
                    )}
                    {candidate.summary && (
                      <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{candidate.summary}</p>
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        {sourceIcon(candidate.sourceType)}
                        {candidate.sourceType}
                      </span>
                      {candidate.language && <span>{candidate.language}</span>}
                      {candidate.stars !== null && <span>★ {candidate.stars.toLocaleString()}</span>}
                      <span>{candidate.license || "NOASSERTION"}</span>
                      {candidate.tags.slice(0, 4).map((tag) => (
                        <span key={tag} className="rounded-full border border-border px-1.5 py-0.5">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 self-start">
                    {candidate.status === "screened" &&
                      candidate.strategyType === "logic" &&
                      candidate.runtimeSupported &&
                      ["provisional", "validated"].includes(candidate.validationStatus) && (
                      <Button
                        size="sm"
                        className="gap-1"
                        onClick={() => void deployPaper(candidate.id)}
                        disabled={
                          deployingId === candidate.id ||
                          deployment?.candidateId === candidate.id
                        }
                      >
                        {deployingId === candidate.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <FlaskConical className="h-3.5 w-3.5" />
                        )}
                        {deployment?.candidateId === candidate.id
                          ? "Deployed"
                          : deployment
                            ? "Replace paper"
                            : "Deploy to paper"}
                      </Button>
                    )}
                    <Button variant="outline" size="sm" className="gap-1" asChild>
                      <a href={candidate.sourceUrl} target="_blank" rel="noopener noreferrer">
                        Open
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </a>
                    </Button>
                  </div>
                </div>
              </GlassCardContent>
            </GlassCard>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Submit a strategy</DialogTitle>
            <DialogDescription>
              GitHub repositories are read as metadata only. X/Twitter threads and articles are
              treated as logic to reproduce, not code to execute.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium">URL</label>
              <Input
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder="https://github.com/owner/repo or https://x.com/.../status/..."
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Name (optional)</label>
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Funding carry v2"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Type</label>
              <Select
                value={strategyType}
                onValueChange={(value) => setStrategyType(value as "code" | "logic")}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="logic">Logic — reproduce the idea</SelectItem>
                  <SelectItem value="code">Code — needs the isolated worker</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Notes (optional)</label>
              <Textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="What is the edge? Entry/exit rules, market, timeframe, risks."
                rows={3}
              />
            </div>
            <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
              <ShieldCheck className="mr-1 inline h-3.5 w-3.5" />
              No code is executed on submission. Code strategies remain quarantined until the
              isolated worker and tournament are available.
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={submitting}>
                Cancel
              </Button>
              <Button onClick={() => void submit()} disabled={submitting || !url.trim()}>
                {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Add to catalog
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
