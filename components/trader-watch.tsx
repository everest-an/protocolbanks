"use client"

import { useCallback, useEffect, useState } from "react"
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Loader2,
  Radar,
  Users,
} from "lucide-react"
import { useUnifiedWallet } from "@/hooks/use-unified-wallet"
import { createAuthenticatedFetch } from "@/lib/authenticated-fetch"
import type { TraderProfile } from "@/lib/strategies/trader-watch"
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
import { Skeleton } from "@/components/ui/skeleton"

const STYLE_STYLE: Record<string, string> = {
  "high-frequency / market-making-like": "border-blue-500/40 text-blue-500",
  "high-frequency directional/scalp": "border-cyan-500/40 text-cyan-500",
  "high-turnover multi-position book": "border-violet-500/40 text-violet-500",
  "multi-position portfolio": "border-indigo-500/40 text-indigo-500",
  "directional position trader": "border-emerald-500/40 text-emerald-500",
  "short-horizon reversal": "border-amber-500/40 text-amber-500",
  "inactive / withdrawn": "border-red-500/40 text-red-500",
  "mixed / insufficient data": "border-border text-muted-foreground",
}

const CONFIDENCE_STYLE: Record<string, string> = {
  high: "border-emerald-500/40 text-emerald-500",
  medium: "border-amber-500/40 text-amber-500",
  low: "border-border text-muted-foreground",
}

function usd(value: number | null): string {
  if (value === null) return "—"
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  })
}

function short(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`
}

export function TraderWatch() {
  const { address } = useUnifiedWallet()
  const [traders, setTraders] = useState<TraderProfile[]>([])
  const [disclaimer, setDisclaimer] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState("")
  const [expanded, setExpanded] = useState<string | null>(null)
  const [testing, setTesting] = useState<string | null>(null)
  const [results, setResults] = useState<
    Record<
      string,
      {
        validationStatus: string
        oosReturnPct: number
        oosSharpe: number
        oosMaxDrawdownPct: number
        positiveFolds: number
        totalFolds: number
        passed: boolean
      }
    >
  >({})

  const load = useCallback(async (target?: string) => {
    if (!address) return
    setLoading(true)
    setError(null)
    try {
      const authFetch = createAuthenticatedFetch(address)
      const response = await authFetch(
        `/api/strategies/traders${target ? `?address=${encodeURIComponent(target)}` : ""}`,
      )
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body?.error || `HTTP ${response.status}`)
      const incoming = (body.traders ?? []) as TraderProfile[]
      setDisclaimer(String(body.disclaimer ?? ""))
      setTraders((prev) => {
        const map = new Map(prev.map((trader) => [trader.address, trader]))
        for (const trader of incoming) map.set(trader.address, trader)
        return [...map.values()].sort(
          (a, b) => Number(b.accountValue > 0) - Number(a.accountValue > 0),
        )
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load traders.")
    } finally {
      setLoading(false)
    }
  }, [address])

  useEffect(() => {
    void load()
  }, [load])

  const testHypothesis = async (traderAddress: string) => {
    if (!address) return
    setTesting(traderAddress)
    setError(null)
    try {
      const authFetch = createAuthenticatedFetch(address)
      const response = await authFetch("/api/strategies/traders/hypothesis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: traderAddress }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body?.error || `HTTP ${response.status}`)
      setResults((prev) => ({
        ...prev,
        [traderAddress]: {
          validationStatus: body.validationStatus,
          oosReturnPct: body.oosReturnPct,
          oosSharpe: body.oosSharpe,
          oosMaxDrawdownPct: body.oosMaxDrawdownPct,
          positiveFolds: body.positiveFolds,
          totalFolds: body.totalFolds,
          passed: body.passed,
        },
      }))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Hypothesis validation failed.")
    } finally {
      setTesting(null)
    }
  }

  const track = async () => {
    const value = query.trim()
    if (!/^0x[a-fA-F0-9]{40}$/.test(value)) {
      setError("Enter a valid Hyperliquid 0x address.")
      return
    }
    if (!address) return
    setLoading(true)
    setError(null)
    try {
      const authFetch = createAuthenticatedFetch(address)
      const response = await authFetch("/api/strategies/traders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: value }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body?.error || `HTTP ${response.status}`)
      const trader = body.trader as TraderProfile
      setTraders((prev) => {
        const map = new Map(prev.map((item) => [item.address, item]))
        map.set(trader.address, { ...trader, history: body.history ?? [] })
        return [...map.values()].sort(
          (a, b) => Number(b.accountValue > 0) - Number(a.accountValue > 0),
        )
      })
      setQuery("")
      setExpanded(trader.address)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not add trader.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <GlassCard>
      <GlassCardHeader>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <GlassCardTitle className="text-lg">Trader Watch</GlassCardTitle>
              <Badge variant="outline">Public data only</Badge>
            </div>
            <GlassCardDescription>
              Track public Hyperliquid addresses and infer style from fills. This is research,
              not copy-trading; the fills do not reveal the original indicators or intent.
            </GlassCardDescription>
          </div>
        </div>
      </GlassCardHeader>
      <GlassCardContent className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void track()
            }}
            placeholder="0x… Hyperliquid address"
            className="font-mono text-xs"
          />
          <Button onClick={() => void track()} disabled={loading || !address}>
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Radar className="mr-2 h-4 w-4" />}
            Track address
          </Button>
        </div>

        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
            {error}
          </div>
        )}

        {loading && traders.length === 0 ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-20 w-full" />
            ))}
          </div>
        ) : traders.length === 0 ? (
          <div className="flex flex-col items-center py-8 text-center text-sm text-muted-foreground">
            <Users className="mb-2 h-6 w-6" />
            No tracked traders yet.
          </div>
        ) : (
          <div className="space-y-2">
            {traders.map((trader) => {
              const isOpen = expanded === trader.address
              return (
                <div key={trader.address} className="rounded-lg border border-border p-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold">{trader.label}</span>
                        <Badge
                          variant="outline"
                          className={STYLE_STYLE[trader.style] ?? ""}
                        >
                          {trader.style}
                        </Badge>
                        <Badge
                          variant="outline"
                          className={CONFIDENCE_STYLE[trader.confidence] ?? ""}
                        >
                          {trader.confidence} confidence
                        </Badge>
                      </div>
                      <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                        {short(trader.address)}
                        {trader.note ? ` · ${trader.note}` : ""}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Equity {usd(trader.accountValue)} · 30d PnL {usd(trader.monthPnl)} ·
                        volume {usd(trader.monthVolume)} · {trader.positions} positions
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="gap-1"
                        onClick={() => setExpanded(isOpen ? null : trader.address)}
                      >
                        {isOpen ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                        {isOpen ? "Hide" : "Profile"}
                      </Button>
                      <Button variant="outline" size="sm" className="gap-1" asChild>
                        <a
                          href={`https://app.hyperliquid.xyz/explorer/address/${trader.address}`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Explorer
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </Button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="mt-3 space-y-2 border-t border-border pt-3 text-xs">
                      <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                        {trader.observations.map((observation) => (
                          <li key={observation}>{observation}</li>
                        ))}
                      </ul>
                      <p className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-foreground">
                        {trader.hypothesis}
                      </p>
                      {trader.hypothesisSupported && trader.suggestedFamily ? (
                        <div className="rounded-lg border border-border p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-foreground">
                              Testable:{" "}
                              <span className="font-medium">
                                {trader.suggestedFamily} {trader.suggestedLookback}h
                              </span>
                            </p>
                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-2"
                              onClick={() => void testHypothesis(trader.address)}
                              disabled={testing === trader.address}
                            >
                              {testing === trader.address && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              )}
                              Test hypothesis
                            </Button>
                          </div>
                          {results[trader.address] && (
                            <p className="mt-2 text-xs text-muted-foreground">
                              <Badge
                                variant="outline"
                                className={
                                  results[trader.address].passed
                                    ? "border-emerald-500/40 text-emerald-500"
                                    : "border-red-500/40 text-red-500"
                                }
                              >
                                {results[trader.address].validationStatus}
                              </Badge>{" "}
                              2y {results[trader.address].oosReturnPct >= 0 ? "+" : ""}
                              {results[trader.address].oosReturnPct.toFixed(2)}% · Sharpe{" "}
                              {results[trader.address].oosSharpe.toFixed(2)} · DD{" "}
                              {results[trader.address].oosMaxDrawdownPct.toFixed(1)}% ·{" "}
                              {results[trader.address].positiveFolds}/
                              {results[trader.address].totalFolds} folds
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="rounded-lg border border-border p-3 text-muted-foreground">
                          {trader.hypothesisReason}
                        </p>
                      )}
                      <p className="text-muted-foreground">
                        {trader.history?.length
                          ? `Tracked ${trader.history.length} daily snapshot${
                              trader.history.length === 1 ? "" : "s"
                            } · latest equity ${usd(
                              trader.history[0]?.equity ?? trader.accountValue,
                            )}`
                          : "Daily snapshots start at 05:15 UTC once the address is saved."}
                      </p>
                      <p className="text-muted-foreground">
                        Inferred from public fills only. Test the hypothesis through the
                        tournament and v2 walk-forward before any paper deployment.
                      </p>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}

        <p className="text-xs text-muted-foreground">
          {disclaimer ||
            "Public Hyperliquid addresses only. Style is inferred from recent fills; it is not the trader's actual strategy and is not copy-trading advice."}
        </p>
      </GlassCardContent>
    </GlassCard>
  )
}
