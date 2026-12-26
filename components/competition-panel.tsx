"use client"

import { useCallback, useEffect, useState } from "react"
import { Loader2, Play, RefreshCw, Trophy } from "lucide-react"
import { toast } from "sonner"
import { useUnifiedWallet } from "@/hooks/use-unified-wallet"
import { createAuthenticatedFetch } from "@/lib/authenticated-fetch"
import {
  GlassCard,
  GlassCardContent,
  GlassCardDescription,
  GlassCardHeader,
  GlassCardTitle,
} from "@/components/ui/glass-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

interface SeatMetrics {
  equity: number
  returnPct: number
  maxDrawdownPct: number
  netPnl: number
  fees: number
  estimatedFee: number
  netPnlAfterFee: number
  benchmarkReturnPct: number | null
  excessReturnPct: number | null
  rankScore: number
  closedTrades: number
  openTrades: number
  winRate: number
  positions: number
  openPositionsPnl: number
  trades: number
}

interface CompetitionSeat {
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
  budgetUsd: number
  status: string
  promotionStatus: string
  startedAt: string
  lastTickAt: string | null
  agentStatus: string | null
  metrics: SeatMetrics
  eligible: boolean
  rank: number
  ranked: boolean
}

interface FeePolicy {
  performanceFeePct: number
  exempt: boolean
  reason: "platform" | "owner" | "external"
  basis: "net_profit"
}

interface CompetitionBenchmark {
  symbol: "BTC"
  windowFrom: string
  windowTo: string
  returnPct: number | null
  cashReturnPct: 0
}

interface CompetitionBoard {
  generatedAt: string
  feePolicy: FeePolicy
  benchmark?: CompetitionBenchmark
  seats: CompetitionSeat[]
}

const fmtUsd = (value: number) =>
  value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function CompetitionPanel() {
  const { address } = useUnifiedWallet()
  const [board, setBoard] = useState<CompetitionBoard | null>(null)
  const [loading, setLoading] = useState(false)
  const [starting, setStarting] = useState(false)
  const [promoting, setPromoting] = useState<string | null>(null)
  const [controlling, setControlling] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!address) return
    setLoading(true)
    try {
      const authFetch = createAuthenticatedFetch(address)
      const response = await authFetch("/api/strategies/competition")
      if (!response.ok) return
      setBoard((await response.json()) as CompetitionBoard)
    } catch {
      // keep the last board visible
    } finally {
      setLoading(false)
    }
  }, [address])

  useEffect(() => {
    if (!address) return
    const authFetch = createAuthenticatedFetch(address)
    let cancelled = false
    authFetch("/api/strategies/competition")
      .then((response) => (response.ok ? response.json() : null))
      .then((body) => {
        if (!cancelled && body) setBoard(body as CompetitionBoard)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [address])

  const start = async () => {
    if (!address) return
    setStarting(true)
    try {
      const authFetch = createAuthenticatedFetch(address)
      const response = await authFetch("/api/strategies/competition", {
        method: "POST",
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body?.error || `HTTP ${response.status}`)
      setBoard(body as CompetitionBoard)
      toast.success("Competition seats created; paper agents will run on the 15m cron")
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Could not start competition")
    } finally {
      setStarting(false)
    }
  }

  const promote = async (seatId: string) => {
    if (!address) return
    setPromoting(seatId)
    try {
      const authFetch = createAuthenticatedFetch(address)
      const response = await authFetch("/api/strategies/competition/promote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seatId }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body?.error || `HTTP ${response.status}`)
      setBoard(body as CompetitionBoard)
      toast.success("Seat approved for live review; live execution is still manual")
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Could not promote seat")
    } finally {
      setPromoting(null)
    }
  }

  const control = async (seatId: string, action: "pause" | "resume") => {
    if (!address) return
    setControlling(seatId)
    try {
      const authFetch = createAuthenticatedFetch(address)
      const response = await authFetch("/api/strategies/competition/control", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seatId, action }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body?.error || `HTTP ${response.status}`)
      setBoard(body as CompetitionBoard)
      toast.success(action === "pause" ? "Seat paused" : "Seat resumed")
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Could not update seat")
    } finally {
      setControlling(null)
    }
  }

  const seats = board?.seats ?? []

  return (
    <GlassCard>
      <GlassCardHeader>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-500" />
              <GlassCardTitle className="text-lg">Model competition</GlassCardTitle>
              <Badge variant="outline">Paper only</Badge>
            </div>
            <GlassCardDescription>
              Your rule baselines and free OpenRouter models each run a $500 virtual
              seat on BTC/ETH/SOL. The 15m paper cron ticks every seat; promote only
              after 30+ days, 20+ closed trades, positive net PnL after a 2× fee
              stress and max drawdown ≤ 10%. Live execution stays manual and a live
              pilot requires provisional or validated status.
            </GlassCardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="gap-2" onClick={() => void load()} disabled={loading}>
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              Refresh
            </Button>
            {seats.length === 0 && (
              <Button size="sm" className="gap-2" onClick={() => void start()} disabled={starting}>
                {starting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
                Start competition
              </Button>
            )}
          </div>
        </div>
      </GlassCardHeader>
      <GlassCardContent>
        {seats.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">
            You do not have any competition seats yet. Start your competition to
            create rule and free-model paper seats for this wallet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-xs">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="py-2 pr-2 font-medium">#</th>
                  <th className="py-2 pr-3 font-medium">Seat</th>
                  <th className="py-2 pr-3 font-medium">Strategy</th>
                  <th className="px-2 py-2 text-right font-medium">Equity</th>
                  <th className="px-2 py-2 text-right font-medium">Return</th>
                  <th className="px-2 py-2 text-right font-medium">Max DD</th>
                  <th className="px-2 py-2 text-right font-medium">Trades</th>
                  <th className="px-2 py-2 text-right font-medium">Win</th>
                  <th className="px-2 py-2 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {seats.map((seat) => (
                  <tr key={seat.id} className="border-b border-border/60 align-top">
                    <td className="py-2 pr-2 tabular-nums text-muted-foreground">
                      {seat.rank > 0 ? seat.rank : "—"}
                    </td>
                    <td className="max-w-[190px] py-2 pr-3">
                      <p className="truncate font-medium">{seat.name}</p>
                      <p className="truncate text-[11px] text-muted-foreground" title={seat.model}>
                        {seat.provider} · {seat.model}
                      </p>
                      {seat.proposalSource === "fallback" && (
                        <Badge
                          variant="outline"
                          className="mt-1 border-amber-500/40 text-amber-500"
                          title={seat.lastError ?? "Model unavailable; fallback baseline used"}
                        >
                          fallback
                        </Badge>
                      )}
                    </td>
                    <td className="max-w-[210px] py-2 pr-3">
                      <p className="truncate font-medium">{seat.family}</p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {seat.paramsLabel}
                      </p>
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      ${fmtUsd(seat.metrics.equity)}
                    </td>
                    <td
                      className={`px-2 py-2 text-right tabular-nums ${
                        seat.metrics.returnPct > 0
                          ? "text-emerald-500"
                          : seat.metrics.returnPct < 0
                            ? "text-red-500"
                            : "text-muted-foreground"
                      }`}
                      title={`Net PnL $${seat.metrics.netPnl.toFixed(2)} · est. fee $${seat.metrics.estimatedFee.toFixed(2)} · after fee $${seat.metrics.netPnlAfterFee.toFixed(2)}${
                        seat.metrics.excessReturnPct === null
                          ? ""
                          : ` · vs BTC ${seat.metrics.excessReturnPct >= 0 ? "+" : ""}${seat.metrics.excessReturnPct.toFixed(2)}%`
                      }`}
                    >
                      {seat.metrics.returnPct > 0 ? "+" : ""}
                      {seat.metrics.returnPct.toFixed(2)}%
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums text-muted-foreground">
                      {seat.metrics.maxDrawdownPct.toFixed(1)}%
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {seat.metrics.closedTrades}
                      {seat.metrics.openTrades > 0 && (
                        <span className="text-muted-foreground"> +{seat.metrics.openTrades}</span>
                      )}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {seat.metrics.winRate.toFixed(0)}%
                    </td>
                    <td className="px-2 py-2 text-right">
                      <div className="flex flex-col items-end gap-1">
                        {seat.promotionStatus === "promoted" ? (
                          <Badge variant="outline" className="border-emerald-500/40 text-emerald-500">
                            Promoted
                          </Badge>
                        ) : seat.eligible ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void promote(seat.id)}
                            disabled={promoting === seat.id}
                          >
                            {promoting === seat.id ? (
                              <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                            ) : null}
                            Promote
                          </Button>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">
                            {seat.status === "paused"
                              ? "paused"
                              : seat.lastTickAt
                                ? "running"
                                : "waiting for tick"}
                          </span>
                        )}
                        {seat.status === "paused" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void control(seat.id, "resume")}
                            disabled={controlling === seat.id}
                          >
                            {controlling === seat.id ? (
                              <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                            ) : null}
                            Resume
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 px-2 text-[11px] text-muted-foreground"
                            onClick={() => void control(seat.id, "pause")}
                            disabled={controlling === seat.id}
                          >
                            {controlling === seat.id ? (
                              <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                            ) : null}
                            Pause
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {board && (
          <div className="mt-3 space-y-1 text-[11px] text-muted-foreground">
            <p>
              Fee policy:{" "}
              {board.feePolicy.exempt
                ? `waived for this wallet (${board.feePolicy.reason})`
                : `${board.feePolicy.performanceFeePct}% of positive net profit (paper estimate)`}
              .
            </p>
            <p>
              Rank = risk-adjusted excess return: (return − BTC buy &amp; hold) ÷ max(1, max
              drawdown %). Cash control = 0%.{" "}
              {board.benchmark?.returnPct != null
                ? `Benchmark BTC buy & hold over the race window: ${board.benchmark.returnPct >= 0 ? "+" : ""}${board.benchmark.returnPct.toFixed(2)}%.`
                : "Benchmark BTC buy & hold unavailable."}{" "}
              Fallback seats and seats with fewer than 5 closed trades are shown but not ranked.
            </p>
            <p>
              Snapshot {new Date(board.generatedAt).toLocaleString()} · {seats.length}{" "}
              seats · paper accounts only. Promotion marks the seat for live review; it
              does not open a live order, and live pilot requires provisional/validated status.
            </p>
          </div>
        )}
      </GlassCardContent>
    </GlassCard>
  )
}
