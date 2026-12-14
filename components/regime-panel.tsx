"use client"

import { useEffect, useState } from "react"
import { Loader2, Settings2, Sparkles } from "lucide-react"
import { toast } from "sonner"
import { useUnifiedWallet } from "@/hooks/use-unified-wallet"
import { createAuthenticatedFetch } from "@/lib/authenticated-fetch"
import type { StrategyCandidateView, StrategyCatalog } from "@/lib/strategies/types"
import type { RegimeMatrix } from "@/lib/strategies/regimes"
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

const LABELS = [
  { key: "trend:trend_up", label: "Trend up" },
  { key: "trend:trend_down", label: "Trend down" },
  { key: "trend:chop", label: "Chop" },
  { key: "volatility:high_vol", label: "High vol" },
  { key: "volatility:low_vol", label: "Low vol" },
  { key: "dispersion:high_dispersion", label: "Dispersion high" },
  { key: "dispersion:low_dispersion", label: "Dispersion low" },
]

interface Config {
  trendThresholdPct: number
  volThresholdPct: number
  dispersionThresholdPct: number
}

function bestBucket(matrix?: RegimeMatrix) {
  if (!matrix) return null
  const entries = Object.entries(matrix)
  if (entries.length === 0) return null
  return entries.sort((a, b) => b[1].avgReturnPct - a[1].avgReturnPct)[0]
}

function formatLabel(key: string): string {
  return key.split(":")[1]?.replace(/_/g, " ") ?? key
}

export function RegimePanel() {
  const { address } = useUnifiedWallet()
  const [candidates, setCandidates] = useState<StrategyCandidateView[]>([])
  const [config, setConfig] = useState<Config | null>(null)
  const [resolution, setResolution] = useState<"2h" | "1h">("2h")
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [suggesting, setSuggesting] = useState(false)
  const [suggestion, setSuggestion] = useState<{
    config: Config
    rationale: string
    provider: string
  } | null>(null)
  const [form, setForm] = useState<Config>({
    trendThresholdPct: 5,
    volThresholdPct: 45,
    dispersionThresholdPct: 5,
  })

  useEffect(() => {
    if (!address) return
    const authFetch = createAuthenticatedFetch(address)
    Promise.all([
      authFetch("/api/strategies?limit=100")
        .then((response) => (response.ok ? (response.json() as Promise<StrategyCatalog>) : null))
        .catch(() => null),
      authFetch("/api/strategies/regime-config")
        .then((response) => (response.ok ? (response.json() as Promise<Config>) : null))
        .catch(() => null),
    ]).then(([catalog, saved]) => {
      if (catalog?.candidates) setCandidates(catalog.candidates)
      if (saved) {
        setConfig(saved)
        setForm(saved)
      }
    })
  }, [address])

  const curated = candidates.filter((candidate) => candidate.sourceType === "curated")
  const rows = curated
    .map((candidate) => {
      const summary = candidate.validationSummary ?? {}
      const exact =
        summary.exact1h && typeof summary.exact1h === "object"
          ? (summary.exact1h as Record<string, unknown>)
          : {}
      const matrix =
        resolution === "1h"
          ? (exact.regimes as RegimeMatrix | undefined)
          : (summary.regimes as RegimeMatrix | undefined)
      return { candidate, matrix }
    })
    .filter((row) => row.matrix && Object.keys(row.matrix).length > 0)

  const save = async () => {
    if (!address) return
    setSaving(true)
    try {
      const authFetch = createAuthenticatedFetch(address)
      const response = await authFetch("/api/strategies/regime-config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body?.error || `HTTP ${response.status}`)
      setConfig(body as Config)
      toast.success("Regime thresholds saved; they apply to the next validation run")
      setOpen(false)
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Could not save thresholds")
    } finally {
      setSaving(false)
    }
  }

  const suggest = async () => {
    if (!address) return
    setSuggesting(true)
    setSuggestion(null)
    try {
      const authFetch = createAuthenticatedFetch(address)
      const response = await authFetch("/api/strategies/regime-config/ai", { method: "POST" })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body?.error || `HTTP ${response.status}`)
      setSuggestion(body)
      setForm(body.config)
      toast.success(`AI suggestion from ${body.provider}; review before applying`)
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "AI suggestion failed")
    } finally {
      setSuggesting(false)
    }
  }

  return (
    <GlassCard>
      <GlassCardHeader>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <GlassCardTitle className="text-lg">Regime matrix</GlassCardTitle>
              <Badge variant="outline">Conditional OOS</Badge>
            </div>
            <GlassCardDescription>
              Average test-window return per fold, grouped by market regime.
              Funding is not labeled until a long archive exists. Thresholds are
              manual; AI can suggest them, but only a fresh walk-forward validates
              the choice.
            </GlassCardDescription>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-md border border-border p-0.5 text-xs">
              <button
                type="button"
                className={`rounded px-2 py-1 ${resolution === "2h" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                onClick={() => setResolution("2h")}
              >
                2h
              </button>
              <button
                type="button"
                className={`rounded px-2 py-1 ${resolution === "1h" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                onClick={() => setResolution("1h")}
              >
                1h
              </button>
            </div>
            <Button variant="outline" size="sm" className="gap-2" onClick={() => setOpen(true)}>
              <Settings2 className="h-4 w-4" />
              Thresholds
            </Button>
          </div>
        </div>
      </GlassCardHeader>
      <GlassCardContent>
        {rows.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">
            No regime data for this resolution yet. Run the 2h or 1h validation first.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] border-collapse text-xs">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">Strategy</th>
                  <th className="px-2 py-2 text-right font-medium">Best</th>
                  {LABELS.map((label) => (
                    <th key={label.key} className="px-2 py-2 text-right font-medium">
                      {label.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ candidate, matrix }) => {
                  const best = bestBucket(matrix)
                  return (
                  <tr key={candidate.id} className="border-b border-border/60">
                    <td className="max-w-[210px] py-2 pr-3">
                      <p className="truncate font-medium">{candidate.name}</p>
                      <Badge variant="outline" className="mt-1">
                        {candidate.validationStatus}
                      </Badge>
                    </td>
                    <td className="px-2 py-2 text-right">
                      {best ? (
                        <div
                          title={`${best[1].winRate}% win rate over ${best[1].folds} folds`}
                        >
                          <p className="font-medium">{formatLabel(best[0])}</p>
                          <p
                            className={
                              best[1].avgReturnPct > 0 ? "text-emerald-500" : "text-red-500"
                            }
                          >
                            {best[1].avgReturnPct > 0 ? "+" : ""}
                            {best[1].avgReturnPct.toFixed(1)}%
                            <span className="ml-1 text-muted-foreground">
                              ({best[1].folds})
                            </span>
                          </p>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    {LABELS.map((label) => {
                      const bucket = matrix?.[label.key]
                      if (!bucket) {
                        return (
                          <td key={label.key} className="px-2 py-2 text-right text-muted-foreground">
                            —
                          </td>
                        )
                      }
                      return (
                        <td
                          key={label.key}
                          className="px-2 py-2 text-right tabular-nums"
                          title={`${bucket.winRate}% win rate over ${bucket.folds} folds`}
                        >
                          <span
                            className={
                              bucket.avgReturnPct > 0
                                ? "text-emerald-500"
                                : bucket.avgReturnPct < 0
                                  ? "text-red-500"
                                  : "text-muted-foreground"
                            }
                          >
                            {bucket.avgReturnPct > 0 ? "+" : ""}
                            {bucket.avgReturnPct.toFixed(1)}%
                          </span>
                          <span className="ml-1 text-muted-foreground">
                            ({bucket.folds})
                          </span>
                        </td>
                      )
                    })}
                  </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </GlassCardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Regime thresholds</DialogTitle>
            <DialogDescription>
              These classify test windows for the matrix. Changing them does not
              rewrite past results; run v2/1h again to re-evaluate.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {[
              { key: "trendThresholdPct", label: "Trend threshold (%)", min: 0.5, max: 20 },
              { key: "volThresholdPct", label: "High-vol threshold (annualized %)", min: 20, max: 180 },
              { key: "dispersionThresholdPct", label: "Dispersion threshold (%)", min: 0.5, max: 20 },
            ].map((field) => (
              <div key={field.key}>
                <label className="mb-1 block text-sm font-medium">{field.label}</label>
                <Input
                  type="number"
                  min={field.min}
                  max={field.max}
                  step={0.1}
                  value={form[field.key as keyof Config]}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      [field.key]: Number(event.target.value),
                    }))
                  }
                />
              </div>
            ))}
            {suggestion && (
              <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs">
                <p className="font-medium">AI suggestion ({suggestion.provider})</p>
                <p className="mt-1 text-muted-foreground">{suggestion.rationale}</p>
              </div>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => void suggest()} disabled={suggesting || saving}>
                {suggesting ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="mr-2 h-4 w-4" />
                )}
                {suggesting ? "Asking…" : "AI suggest"}
              </Button>
              <Button onClick={() => void save()} disabled={saving || suggesting}>
                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Save thresholds
              </Button>
            </div>
            {config && (
              <p className="text-xs text-muted-foreground">
                Current saved: trend {config.trendThresholdPct}% · vol{" "}
                {config.volThresholdPct}% · dispersion {config.dispersionThresholdPct}%
              </p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </GlassCard>
  )
}
