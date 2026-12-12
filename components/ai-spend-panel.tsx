"use client"

import { useEffect, useMemo, useState } from "react"
import {
  Activity,
  ArrowRight,
  Code2,
  Gauge,
  Sparkles,
  Users,
} from "lucide-react"
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { toast } from "sonner"
import { useUnifiedWallet } from "@/hooks/use-unified-wallet"
import { useDemo } from "@/contexts/demo-context"
import { createAuthenticatedFetch } from "@/lib/authenticated-fetch"
import { ensureSiweToken } from "@/lib/auth/siwe-client"
import { buildDemoAiSpendSummary } from "@/lib/ai-usage/demo"
import type { AiSpendBreakdownRow, AiSpendSummary } from "@/lib/ai-usage/types"
import {
  GlassCard,
  GlassCardContent,
  GlassCardDescription,
  GlassCardHeader,
  GlassCardTitle,
} from "@/components/ui/glass-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

const RANGES = [
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
]

function usd(value: number, digits = 2): string {
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

function money(value: number): string {
  return usd(value, value > 0 && value < 1 ? 4 : 2)
}

function compact(value: number): string {
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value)
}

function BreakdownList({
  rows,
  empty,
  limit = 6,
}: {
  rows: AiSpendBreakdownRow[]
  empty: string
  limit?: number
}) {
  if (rows.length === 0) {
    return <p className="py-6 text-sm text-muted-foreground">{empty}</p>
  }

  return (
    <div className="space-y-4">
      {rows.slice(0, limit).map((row) => (
        <div key={row.key} className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate font-medium" title={row.label}>
              {row.label}
            </span>
            <span className="shrink-0 tabular-nums text-muted-foreground">
              {money(row.costUsd)} · {row.share.toFixed(1)}%
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${Math.max(1, Math.min(100, row.share))}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}

const CURL_EXAMPLE = `curl -X POST https://www.protocolbanks.com/api/ai-usage \\
  -H "Authorization: Bearer pb_your_key" \\
  -H "Content-Type: application/json" \\
  -d '{
    "records": [{
      "provider": "anthropic",
      "model": "claude-sonnet-4-5",
      "inputTokens": 120000,
      "cachedInputTokens": 80000,
      "outputTokens": 18000,
      "customer": "acme",
      "workflow": "support-triage",
      "agentId": "your-agent-uuid",
      "occurredAt": "2026-12-12T09:00:00Z",
      "idempotencyKey": "req_01"
    }]
  }'`

export function AiSpendPanel() {
  const { address, signMessage } = useUnifiedWallet()
  const { isDemoMode } = useDemo()
  const [days, setDays] = useState("30")
  const [summary, setSummary] = useState<AiSpendSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [needsAuth, setNeedsAuth] = useState(false)
  const [authLoading, setAuthLoading] = useState(false)
  const [ingestOpen, setIngestOpen] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  const demoSummary = useMemo(
    () => (isDemoMode ? buildDemoAiSpendSummary(Number(days)) : null),
    [isDemoMode, days],
  )

  useEffect(() => {
    let cancelled = false

    if (isDemoMode) {
      return () => {
        cancelled = true
      }
    }

    if (!address) {
      return () => {
        cancelled = true
      }
    }

    const authFetch = createAuthenticatedFetch(address, { isDemoMode })

    const load = async () => {
      setLoading(true)
      setError(null)
      setNeedsAuth(false)
      try {
        const response = await authFetch(`/api/ai-usage/summary?days=${days}`)
        if (response.status === 401) {
          if (!cancelled) {
            setSummary(null)
            setNeedsAuth(true)
          }
          return
        }
        const body = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(body?.error || `HTTP ${response.status}`)
        if (!cancelled) setSummary(body as AiSpendSummary)
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "Could not load AI spend.")
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void load()

    return () => {
      cancelled = true
    }
  }, [address, days, isDemoMode, reloadKey])

  const handleSignIn = async () => {
    if (!address || !signMessage) return
    setAuthLoading(true)
    try {
      await ensureSiweToken(address, signMessage)
      setNeedsAuth(false)
      setReloadKey((value) => value + 1)
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Sign-in failed.")
    } finally {
      setAuthLoading(false)
    }
  }

  const viewSummary = isDemoMode ? demoSummary : summary
  const showLoading = !isDemoMode && loading
  const totals = viewSummary?.totals
  const average = totals && totals.requests > 0 ? totals.costUsd / totals.requests : 0

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">AI token spend</Badge>
          {isDemoMode && <Badge variant="secondary">Sample data</Badge>}
          {!isDemoMode && !needsAuth && error && (
            <Badge variant="destructive">Load failed</Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Select value={days} onValueChange={setDays}>
            <SelectTrigger className="h-8 w-[150px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RANGES.map((range) => (
                <SelectItem key={range.value} value={range.value}>
                  {range.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" className="gap-2" onClick={() => setIngestOpen(true)}>
            <Code2 className="h-4 w-4" />
            Ingestion API
          </Button>
        </div>
      </div>

      {!isDemoMode && !needsAuth && error && (
        <div className="flex items-center justify-between rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
          <span>{error}</span>
          <Button variant="ghost" size="sm" onClick={() => setReloadKey((value) => value + 1)}>
            Retry
          </Button>
        </div>
      )}

      {!isDemoMode && needsAuth ? (
        <GlassCard className="border-dashed">
          <GlassCardContent className="flex flex-col items-center justify-center py-14 text-center">
            <div className="mb-4 rounded-full bg-primary/10 p-4">
              <Sparkles className="h-8 w-8 text-primary" />
            </div>
            <h3 className="text-lg font-semibold">Sign in to see AI spend</h3>
            <p className="mt-2 max-w-md text-sm text-muted-foreground">
              Your wallet is connected, but this report needs a signed session. Signing is free,
              does not move funds, and is only used to authenticate the request.
            </p>
            <Button className="mt-5 gap-2" onClick={handleSignIn} disabled={authLoading}>
              {authLoading ? "Waiting for signature…" : "Sign in"}
            </Button>
          </GlassCardContent>
        </GlassCard>
      ) : showLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <GlassCard key={index}>
              <GlassCardContent className="space-y-3 pt-5">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-7 w-32" />
              </GlassCardContent>
            </GlassCard>
          ))}
        </div>
      ) : viewSummary && totals && totals.requests > 0 ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <GlassCard>
              <GlassCardContent className="pt-5">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Sparkles className="h-4 w-4 text-primary" />
                  AI spend
                </div>
                <p className="mt-2 text-2xl font-semibold tabular-nums">{money(totals.costUsd)}</p>
                <p className="mt-1 text-xs text-muted-foreground">Last {viewSummary.days} days</p>
              </GlassCardContent>
            </GlassCard>
            <GlassCard>
              <GlassCardContent className="pt-5">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Activity className="h-4 w-4 text-blue-500" />
                  Requests
                </div>
                <p className="mt-2 text-2xl font-semibold tabular-nums">{compact(totals.requests)}</p>
                <p className="mt-1 text-xs text-muted-foreground">Reported model calls</p>
              </GlassCardContent>
            </GlassCard>
            <GlassCard>
              <GlassCardContent className="pt-5">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Gauge className="h-4 w-4 text-emerald-500" />
                  Tokens
                </div>
                <p className="mt-2 text-2xl font-semibold tabular-nums">{compact(totals.totalTokens)}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {compact(totals.inputTokens)} in · {compact(totals.cachedInputTokens)} cached ·{" "}
                  {compact(totals.outputTokens)} out
                </p>
              </GlassCardContent>
            </GlassCard>
            <GlassCard>
              <GlassCardContent className="pt-5">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Users className="h-4 w-4 text-amber-500" />
                  Avg / request
                </div>
                <p className="mt-2 text-2xl font-semibold tabular-nums">{usd(average, 4)}</p>
                <p className="mt-1 text-xs text-muted-foreground">Blended across models</p>
              </GlassCardContent>
            </GlassCard>
          </div>

          <GlassCard>
            <GlassCardHeader>
              <GlassCardTitle className="text-lg">Daily AI spend</GlassCardTitle>
              <GlassCardDescription>
                Token cost computed per request; prompts and completions are never stored.
              </GlassCardDescription>
            </GlassCardHeader>
            <GlassCardContent>
              <ResponsiveContainer width="100%" height={260}>
                <AreaChart data={viewSummary.daily} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="aiSpendFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(value: string) => value.slice(5)}
                    minTickGap={24}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={56}
                    tickFormatter={(value: number) => `$${value}`}
                  />
                  <Tooltip
                    formatter={(value: number) => [money(Number(value)), "Spend"]}
                    labelFormatter={(label) => String(label)}
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "8px",
                      color: "hsl(var(--foreground))",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="costUsd"
                    stroke="#6366f1"
                    strokeWidth={2}
                    fill="url(#aiSpendFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </GlassCardContent>
          </GlassCard>

          <div className="grid gap-4 lg:grid-cols-2">
            <GlassCard>
              <GlassCardHeader>
                <GlassCardTitle className="text-lg">Spend by model</GlassCardTitle>
                <GlassCardDescription>Which provider and model is consuming the budget</GlassCardDescription>
              </GlassCardHeader>
              <GlassCardContent>
                <BreakdownList rows={viewSummary.models} empty="No model usage in this period." />
              </GlassCardContent>
            </GlassCard>

            <GlassCard>
              <GlassCardHeader>
                <GlassCardTitle className="text-lg">Spend by agent</GlassCardTitle>
                <GlassCardDescription>Token cost attributed to each agent</GlassCardDescription>
              </GlassCardHeader>
              <GlassCardContent>
                <BreakdownList rows={viewSummary.agents} empty="No agent attribution yet." />
              </GlassCardContent>
            </GlassCard>

            <GlassCard>
              <GlassCardHeader>
                <GlassCardTitle className="text-lg">Spend by customer</GlassCardTitle>
                <GlassCardDescription>Cost beside the account that generated it</GlassCardDescription>
              </GlassCardHeader>
              <GlassCardContent>
                <BreakdownList rows={viewSummary.customers} empty="No customer labels yet." />
              </GlassCardContent>
            </GlassCard>

            <GlassCard>
              <GlassCardHeader>
                <GlassCardTitle className="text-lg">Spend by workflow</GlassCardTitle>
                <GlassCardDescription>Find the workflows that need a cheaper model</GlassCardDescription>
              </GlassCardHeader>
              <GlassCardContent>
                <BreakdownList rows={viewSummary.workflows} empty="No workflow labels yet." />
              </GlassCardContent>
            </GlassCard>
          </div>
        </>
      ) : (
        <GlassCard className="border-dashed">
          <GlassCardContent className="flex flex-col items-center justify-center py-14 text-center">
            <div className="mb-4 rounded-full bg-primary/10 p-4">
              <Sparkles className="h-8 w-8 text-primary" />
            </div>
            <h3 className="text-lg font-semibold">No AI usage recorded yet</h3>
            <p className="mt-2 max-w-md text-sm text-muted-foreground">
              Point your AI gateway or agent at the usage endpoint to see spend by model, agent,
              customer and workflow. Only token counts and cost are stored — never prompts.
            </p>
            <Button className="mt-5 gap-2" onClick={() => setIngestOpen(true)}>
              <Code2 className="h-4 w-4" />
              View ingestion API
            </Button>
          </GlassCardContent>
        </GlassCard>
      )}

      <Dialog open={ingestOpen} onOpenChange={setIngestOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Send AI usage</DialogTitle>
            <DialogDescription>
              Report token usage from your gateway, SDK, or agent runtime. Batch up to 500 records
              per request.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 text-sm">
            <div className="rounded-lg border border-border bg-muted/40 p-3">
              <p className="font-medium">POST /api/ai-usage</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Auth: <code>Authorization: Bearer pb_…</code> with write permission, or an agent
                key. <code>costUsd</code> is optional for models in the price book, required for
                everything else.
              </p>
            </div>
            <pre className="max-h-72 overflow-auto rounded-lg border border-border bg-muted/60 p-3 text-xs leading-relaxed">
              <code>{CURL_EXAMPLE}</code>
            </pre>
            <div className="flex items-start gap-2 rounded-lg border border-border p-3 text-xs text-muted-foreground">
              <ArrowRight className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Token counts are split into uncached input, cached input, and output. Use
                <code className="mx-1">idempotencyKey</code> to make retries safe. Prompts,
                completions and provider keys are never accepted.
              </span>
            </div>
            <div className="flex justify-end">
              <Button variant="outline" asChild>
                <a
                  href="https://github.com/everest-an/protocolbanks/blob/main/docs/ai-spend.md"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Read the docs
                </a>
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
