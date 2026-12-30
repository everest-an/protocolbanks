"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import {
  ExternalLink,
  GitFork,
  Globe,
  History,
  Loader2,
  Lock,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Square,
  EyeOff,
} from "lucide-react"
import { toast } from "sonner"
import { useUnifiedWallet } from "@/hooks/use-unified-wallet"
import { createAuthenticatedFetch } from "@/lib/authenticated-fetch"
import { ensureSiweToken } from "@/lib/auth/siwe-client"
import {
  DEFINITION_FAMILIES,
  DEFAULT_DEFINITION_PARAMS,
  type DefinitionFamily,
} from "@/lib/strategies/params"
import {
  STRATEGY_VISIBILITIES,
  STRATEGY_VISIBILITY_LABELS,
  type StrategyVisibility,
} from "@/lib/strategies/definition-rules"
import type { StrategyDeploymentView } from "@/lib/strategies/types"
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

interface DefinitionView {
  id: string
  slug: string
  name: string
  summary: string | null
  thesis: string | null
  family: string
  params: Record<string, unknown>
  tags: string[]
  source: string
  visibility: StrategyVisibility
  status: string
  version: number
  revisionCount: number
  ownerLabel: string
  isOwner: boolean
  forkedFrom: { id: string; slug: string; name: string } | null
  forks: number
  profileUrl: string | null
  publishedAt: string | null
  createdAt: string
  updatedAt: string
}

interface RevisionView {
  version: number
  name: string
  summary: string | null
  thesis: string | null
  family: string
  params: Record<string, unknown>
  tags: string[]
  createdAt: string
}

const FAMILY_LABELS: Record<string, string> = {
  momentum: "Momentum",
  mean_reversion: "Mean reversion",
  funding_carry: "Funding carry",
}

function visibilityIcon(visibility: StrategyVisibility) {
  if (visibility === "public") return <Globe className="h-3 w-3" />
  if (visibility === "unlisted") return <EyeOff className="h-3 w-3" />
  return <Lock className="h-3 w-3" />
}

function paramsFor(family: DefinitionFamily): string {
  return JSON.stringify(DEFAULT_DEFINITION_PARAMS[family], null, 2)
}

function asFamily(value: string): DefinitionFamily {
  return (DEFINITION_FAMILIES as readonly string[]).includes(value)
    ? (value as DefinitionFamily)
    : "momentum"
}

function fmtUsd(value: number): string {
  return value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/**
 * Strategy definitions workspace in Strategy Lab: create/edit definitions
 * (content edits bump version + keep revisions), control visibility, open
 * public profiles, fork provenance and deploy/pause the existing paper runtime.
 * Deploying here only touches the simulated paper ledger — never real orders.
 */
export function StrategyDefinitionsPanel({
  address,
  activeDeployment,
  onDeploymentChange,
}: {
  address: string
  /** Existing Strategy Lab active deployment state (single source of truth). */
  activeDeployment?: StrategyDeploymentView | null
  onDeploymentChange?: () => void | Promise<void>
}) {
  const { signMessage } = useUnifiedWallet()
  const signRef = useRef(signMessage)
  useEffect(() => {
    signRef.current = signMessage
  }, [signMessage])

  const [definitions, setDefinitions] = useState<DefinitionView[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [updating, setUpdating] = useState<string | null>(null)
  const [deploymentBusy, setDeploymentBusy] = useState<string | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [name, setName] = useState("")
  const [summary, setSummary] = useState("")
  const [thesis, setThesis] = useState("")
  const [family, setFamily] = useState<DefinitionFamily>("momentum")
  const [visibility, setVisibility] = useState<StrategyVisibility>("private")
  const [paramsText, setParamsText] = useState(paramsFor("momentum"))
  const [historyOpen, setHistoryOpen] = useState(false)
  const [historyDefinition, setHistoryDefinition] = useState<DefinitionView | null>(null)
  const [revisions, setRevisions] = useState<RevisionView[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const [restoringVersion, setRestoringVersion] = useState<number | null>(null)

  const authFetch = useCallback(
    async (input: string, init?: RequestInit): Promise<Response> => {
      const fetcher = createAuthenticatedFetch(address)
      let response = await fetcher(input, init)
      if (response.status === 401 && signRef.current) {
        try {
          await ensureSiweToken(address, signRef.current)
        } catch {
          return response
        }
        response = await fetcher(input, init)
      }
      return response
    },
    [address],
  )

  const load = useCallback(async () => {
    if (!address) return
    setLoading(true)
    setError(null)
    try {
      const response = await authFetch("/api/strategies/definitions")
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body?.error || `HTTP ${response.status}`)
      setDefinitions((body.definitions ?? []) as DefinitionView[])
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load your strategies")
    } finally {
      setLoading(false)
    }
  }, [address, authFetch])

  useEffect(() => {
    if (!address) return
    let cancelled = false
    authFetch("/api/strategies/definitions")
      .then(async (response) => {
        const body = await response.json().catch(() => ({}))
        return { ok: response.ok, status: response.status, body }
      })
      .then(({ ok, status, body }) => {
        if (cancelled) return
        if (!ok) throw new Error((body as { error?: string })?.error || `HTTP ${status}`)
        setDefinitions(
          ((body as { definitions?: DefinitionView[] }).definitions ?? []) as DefinitionView[],
        )
        setError(null)
      })
      .catch((cause) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "Could not load your strategies")
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [address, authFetch])

  const changeFamily = (value: string) => {
    const next = asFamily(value)
    setFamily(next)
    // Only auto-fill defaults when creating; editing keeps the existing params
    // text so a family switch does not silently discard custom values.
    if (!editingId) setParamsText(paramsFor(next))
  }

  const openCreateDialog = () => {
    setEditingId(null)
    setFormError(null)
    setName("")
    setSummary("")
    setThesis("")
    setFamily("momentum")
    setVisibility("private")
    setParamsText(paramsFor("momentum"))
    setDialogOpen(true)
  }

  const openEditDialog = (definition: DefinitionView) => {
    setEditingId(definition.id)
    setFormError(null)
    setName(definition.name)
    setSummary(definition.summary ?? "")
    setThesis(definition.thesis ?? "")
    setFamily(asFamily(definition.family))
    setVisibility(definition.visibility)
    setParamsText(JSON.stringify(definition.params, null, 2))
    setDialogOpen(true)
  }

  const submit = async () => {
    setFormError(null)
    let params: Record<string, unknown>
    try {
      const parsed = JSON.parse(paramsText) as unknown
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Params must be a JSON object")
      }
      params = parsed as Record<string, unknown>
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : "Params must be valid JSON")
      return
    }
    setSaving(true)
    try {
      const editing = editingId ? definitions.find((item) => item.id === editingId) : null
      const response = editingId
        ? await authFetch(`/api/strategies/definitions/${encodeURIComponent(editingId)}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name,
              summary: summary.trim() ? summary : null,
              thesis: thesis.trim() ? thesis : null,
              family,
              params,
            }),
          })
        : await authFetch("/api/strategies/definitions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name,
              summary: summary || undefined,
              thesis: thesis || undefined,
              family,
              params,
              visibility,
            }),
          })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body?.error || `HTTP ${response.status}`)
      const updated = body.definition as DefinitionView
      if (editingId) {
        setDefinitions((current) =>
          current.map((item) => (item.id === updated.id ? updated : item)),
        )
        toast.success(
          editing && updated.version > editing.version
            ? `Strategy updated to v${updated.version}`
            : "Strategy details updated",
        )
      } else {
        toast.success("Strategy definition created")
        await load()
      }
      setDialogOpen(false)
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : "Could not save strategy")
    } finally {
      setSaving(false)
    }
  }

  const changeVisibility = async (id: string, next: StrategyVisibility) => {
    setUpdating(id)
    try {
      const response = await authFetch(`/api/strategies/definitions/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visibility: next }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body?.error || `HTTP ${response.status}`)
      const updated = body.definition as DefinitionView
      setDefinitions((current) => current.map((item) => (item.id === id ? updated : item)))
      toast.success(`Visibility set to ${STRATEGY_VISIBILITY_LABELS[next].toLowerCase()}`)
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Could not update visibility")
    } finally {
      setUpdating(null)
    }
  }

  const deployToPaper = async (definition: DefinitionView) => {
    setDeploymentBusy(definition.id)
    try {
      const response = await authFetch(
        `/api/strategies/definitions/${encodeURIComponent(definition.id)}/deploy`,
        { method: "POST" },
      )
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body?.error || `HTTP ${response.status}`)
      toast.success(`Paper deployment started for ${definition.name} v${definition.version}`)
      await onDeploymentChange?.()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Could not deploy to paper")
    } finally {
      setDeploymentBusy(null)
    }
  }

  const stopPaper = async () => {
    if (!activeDeployment) return
    const busyKey = activeDeployment.definitionId ?? activeDeployment.id
    setDeploymentBusy(busyKey)
    try {
      const response = await authFetch("/api/strategies/deployments/stop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: activeDeployment.id }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body?.error || `HTTP ${response.status}`)
      toast.success("Paper deployment stopped; new entries are paused")
      await onDeploymentChange?.()
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Could not stop the paper deployment")
    } finally {
      setDeploymentBusy(null)
    }
  }

  const openHistory = async (definition: DefinitionView) => {
    setHistoryDefinition(definition)
    setRevisions([])
    setHistoryError(null)
    setHistoryOpen(true)
    setHistoryLoading(true)
    try {
      const response = await authFetch(
        `/api/strategies/definitions/${encodeURIComponent(definition.id)}/revisions`,
      )
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body?.error || `HTTP ${response.status}`)
      setRevisions((body.revisions ?? []) as RevisionView[])
    } catch (cause) {
      setHistoryError(cause instanceof Error ? cause.message : "Could not load revision history")
    } finally {
      setHistoryLoading(false)
    }
  }

  const restoreRevision = async (version: number) => {
    if (!historyDefinition) return
    setRestoringVersion(version)
    try {
      const response = await authFetch(
        `/api/strategies/definitions/${encodeURIComponent(historyDefinition.id)}/restore`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ version }),
        },
      )
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body?.error || `HTTP ${response.status}`)
      const updated = body.definition as DefinitionView
      setDefinitions((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      )
      toast.success(`Restored v${version} as v${updated.version}`)
      setHistoryOpen(false)
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Could not restore revision")
    } finally {
      setRestoringVersion(null)
    }
  }

  const editing = editingId ? definitions.find((item) => item.id === editingId) ?? null : null

  return (
    <GlassCard>
      <GlassCardHeader>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <GitFork className="h-4 w-4 text-primary" />
              <GlassCardTitle className="text-lg">My strategy definitions</GlassCardTitle>
              <Badge variant="outline">Paper deployable</Badge>
            </div>
            <GlassCardDescription>
              First-class strategy identities: metadata, thesis, family and parameters. Keep them
              private, share an unlisted link, or publish a public profile. Editing content creates
              a new version with history. &quot;Deploy to paper&quot; runs the existing simulated
              paper runtime ($100–$500, 15-minute cron, never real orders) and ends any other
              active paper deployment for this wallet.
            </GlassCardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="gap-2"
              onClick={() => void load()}
              disabled={loading}
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              Refresh
            </Button>
            <Button size="sm" className="gap-2" onClick={openCreateDialog}>
              <Plus className="h-4 w-4" />
              New strategy
            </Button>
          </div>
        </div>
      </GlassCardHeader>
      <GlassCardContent>
        {error && (
          <div className="mb-3 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
            {error}
          </div>
        )}
        {loading && definitions.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">Loading your strategy definitions…</p>
        ) : definitions.length === 0 ? (
          <div className="rounded-lg border border-dashed p-6 text-center">
            <p className="text-sm text-muted-foreground">
              No strategy definitions yet. Create one here, or fork a public strategy from the{" "}
              <Link href="/leaderboard" className="underline underline-offset-4">
                leaderboard
              </Link>{" "}
              or{" "}
              <Link href="/strategy" className="underline underline-offset-4">
                strategy directory
              </Link>
              .
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {definitions.map((definition) => {
              const runningHere = activeDeployment?.definitionId === definition.id
              const busy = deploymentBusy === definition.id
              return (
                <div
                  key={definition.id}
                  className={`rounded-lg border p-4 ${
                    runningHere
                      ? "border-violet-500/30 bg-violet-500/[0.04]"
                      : "border-border/60 bg-background/40"
                  }`}
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{definition.name}</span>
                        <Badge variant="outline" className="gap-1">
                          {visibilityIcon(definition.visibility)}
                          {STRATEGY_VISIBILITY_LABELS[definition.visibility]}
                        </Badge>
                        <Badge variant="secondary">
                          {FAMILY_LABELS[definition.family] ?? definition.family}
                        </Badge>
                        <Badge variant="outline">v{definition.version}</Badge>
                        {definition.source === "fork" && (
                          <Badge variant="outline" className="gap-1">
                            <GitFork className="h-3 w-3" />
                            Forked
                          </Badge>
                        )}
                        {runningHere && (
                          <Badge
                            variant="outline"
                            className="gap-1 border-violet-500/40 text-violet-500"
                          >
                            <Play className="h-3 w-3" />
                            Paper running
                          </Badge>
                        )}
                      </div>
                      {definition.summary && (
                        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                          {definition.summary}
                        </p>
                      )}
                      <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                        /strategy/{definition.slug} · {definition.forks} fork
                        {definition.forks === 1 ? "" : "s"} · {definition.revisionCount} revision
                        {definition.revisionCount === 1 ? "" : "s"} · updated{" "}
                        {definition.updatedAt.slice(0, 10)}
                      </p>
                      {runningHere && activeDeployment && (
                        <p className="mt-1.5 font-mono text-[11px] text-violet-500">
                          paper v{activeDeployment.definitionVersion ?? definition.version} ·{" "}
                          {activeDeployment.metrics?.trades ?? 0} trades · equity $
                          {fmtUsd(activeDeployment.metrics?.equity ?? activeDeployment.budgetUsd)} ·
                          {" "}
                          <span
                            className={
                              (activeDeployment.metrics?.returnPct ?? 0) >= 0
                                ? "text-emerald-500"
                                : "text-red-500"
                            }
                          >
                            {(activeDeployment.metrics?.returnPct ?? 0) >= 0 ? "+" : ""}
                            {(activeDeployment.metrics?.returnPct ?? 0).toFixed(2)}%
                          </span>
                        </p>
                      )}
                      {definition.forkedFrom && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          Forked from{" "}
                          {definition.forkedFrom.slug ? (
                            <Link
                              href={`/strategy/${definition.forkedFrom.slug}`}
                              className="underline underline-offset-4"
                              target="_blank"
                            >
                              {definition.forkedFrom.name}
                            </Link>
                          ) : (
                            definition.forkedFrom.name
                          )}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="w-[132px]">
                        <Select
                          value={definition.visibility}
                          onValueChange={(value) =>
                            void changeVisibility(definition.id, value as StrategyVisibility)
                          }
                          disabled={updating === definition.id}
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {STRATEGY_VISIBILITIES.map((item) => (
                              <SelectItem key={item} value={item}>
                                {STRATEGY_VISIBILITY_LABELS[item]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1.5"
                        onClick={() => openEditDialog(definition)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1.5"
                        onClick={() => void openHistory(definition)}
                      >
                        <History className="h-3.5 w-3.5" />
                        History
                      </Button>
                      {runningHere ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="gap-1.5"
                          onClick={() => void stopPaper()}
                          disabled={busy}
                        >
                          {busy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Square className="h-3.5 w-3.5" />
                          )}
                          Stop paper
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          className="gap-1.5"
                          onClick={() => void deployToPaper(definition)}
                          disabled={busy}
                          title="Start a simulated paper deployment; ends any current active paper deployment"
                        >
                          {busy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Play className="h-3.5 w-3.5" />
                          )}
                          Deploy to paper
                        </Button>
                      )}
                      {definition.profileUrl && (
                        <Button variant="outline" size="sm" className="gap-1.5" asChild>
                          <Link href={definition.profileUrl} target="_blank">
                            <ExternalLink className="h-3.5 w-3.5" />
                            View profile
                          </Link>
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </GlassCardContent>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingId ? "Edit strategy definition" : "New strategy definition"}
            </DialogTitle>
            <DialogDescription>
              {editingId
                ? "Changing the name, thesis, family or parameters creates a new version and keeps a revision record. Existing paper deployments keep the version they started with. Visibility changes do not bump the version."
                : "A definition stores metadata and parameters only. It starts private and is not deployed until you start a paper deployment. Parameter bounds are clamped to the paper runtime ranges."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs text-muted-foreground" htmlFor="def-name">
                Name
              </label>
              <Input
                id="def-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="BTC momentum, 4h"
                maxLength={80}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-muted-foreground" htmlFor="def-summary">
                Summary
              </label>
              <Input
                id="def-summary"
                value={summary}
                onChange={(event) => setSummary(event.target.value)}
                placeholder="One-line description shown on the profile"
                maxLength={300}
              />
            </div>
            <div className={editingId ? "" : "grid gap-3 sm:grid-cols-2"}>
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">Family</label>
                <Select value={family} onValueChange={changeFamily}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DEFINITION_FAMILIES.map((item) => (
                      <SelectItem key={item} value={item}>
                        {FAMILY_LABELS[item] ?? item}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {!editingId && (
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">Visibility</label>
                  <Select
                    value={visibility}
                    onValueChange={(value) => setVisibility(value as StrategyVisibility)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STRATEGY_VISIBILITIES.map((item) => (
                        <SelectItem key={item} value={item}>
                          {STRATEGY_VISIBILITY_LABELS[item]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs text-muted-foreground" htmlFor="def-thesis">
                Thesis / hypothesis
              </label>
              <Textarea
                id="def-thesis"
                value={thesis}
                onChange={(event) => setThesis(event.target.value)}
                placeholder="Economic mechanism, expected regime, what would invalidate it"
                rows={3}
                maxLength={1200}
              />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="block text-xs text-muted-foreground" htmlFor="def-params">
                  Parameters (JSON)
                </label>
                <button
                  type="button"
                  className="text-[11px] text-muted-foreground underline underline-offset-4 hover:text-foreground"
                  onClick={() => setParamsText(paramsFor(family))}
                >
                  Use defaults
                </button>
              </div>
              <Textarea
                id="def-params"
                value={paramsText}
                onChange={(event) => setParamsText(event.target.value)}
                rows={8}
                className="font-mono text-xs"
              />
            </div>
            {editing && (
              <p className="font-mono text-[11px] text-muted-foreground">
                currently v{editing.version} · {editing.revisionCount} revision
                {editing.revisionCount === 1 ? "" : "s"}
              </p>
            )}
            {formError && <p className="text-sm text-red-400">{formError}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
                Cancel
              </Button>
              <Button onClick={() => void submit()} disabled={saving}>
                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                {editingId ? "Save changes" : "Create definition"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Revision history · {historyDefinition?.name}</DialogTitle>
            <DialogDescription>
              Content edits create a new version. Restoring an older version creates another new
              version (history stays append-only) and existing paper deployments keep the version
              they started with.
            </DialogDescription>
          </DialogHeader>
          {historyLoading ? (
            <p className="py-4 text-sm text-muted-foreground">Loading revisions…</p>
          ) : historyError ? (
            <p className="py-2 text-sm text-red-400">{historyError}</p>
          ) : revisions.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">No revisions found.</p>
          ) : (
            <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
              {revisions.map((revision) => {
                const current = historyDefinition?.version === revision.version
                return (
                  <div key={revision.version} className="rounded-lg border border-border/60 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline">v{revision.version}</Badge>
                        {current ? <Badge variant="secondary">Current</Badge> : null}
                        <span className="text-xs text-muted-foreground">
                          {new Date(revision.createdAt).toLocaleString()}
                        </span>
                      </div>
                      {!current ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="gap-1.5"
                          onClick={() => void restoreRevision(revision.version)}
                          disabled={restoringVersion !== null}
                        >
                          {restoringVersion === revision.version ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <RotateCcw className="h-3.5 w-3.5" />
                          )}
                          Restore
                        </Button>
                      ) : null}
                    </div>
                    <p className="mt-2 text-sm font-medium">{revision.name}</p>
                    {revision.summary && (
                      <p className="mt-1 text-xs text-muted-foreground">{revision.summary}</p>
                    )}
                    <p className="mt-2 break-words font-mono text-[11px] text-muted-foreground">
                      {FAMILY_LABELS[revision.family] ?? revision.family} ·{" "}
                      {JSON.stringify(revision.params)}
                    </p>
                  </div>
                )
              })}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </GlassCard>
  )
}
