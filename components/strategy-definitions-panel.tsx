"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import {
  ExternalLink,
  GitFork,
  Globe,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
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
  ownerLabel: string
  isOwner: boolean
  forkedFrom: { id: string; slug: string; name: string } | null
  forks: number
  profileUrl: string | null
  publishedAt: string | null
  createdAt: string
  updatedAt: string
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

/**
 * Strategy definitions workspace in Strategy Lab: create private definitions,
 * publish/unlist them, open their public profile and see forks. Creating or
 * forking a definition never deploys it or touches the trading ledger.
 */
export function StrategyDefinitionsPanel({ address }: { address: string }) {
  const { signMessage } = useUnifiedWallet()
  const signRef = useRef(signMessage)
  useEffect(() => {
    signRef.current = signMessage
  }, [signMessage])

  const [definitions, setDefinitions] = useState<DefinitionView[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [updating, setUpdating] = useState<string | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [name, setName] = useState("")
  const [summary, setSummary] = useState("")
  const [thesis, setThesis] = useState("")
  const [family, setFamily] = useState<DefinitionFamily>("momentum")
  const [visibility, setVisibility] = useState<StrategyVisibility>("private")
  const [paramsText, setParamsText] = useState(paramsFor("momentum"))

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
        setDefinitions(((body as { definitions?: DefinitionView[] }).definitions ?? []) as DefinitionView[])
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
    const next = value as DefinitionFamily
    setFamily(next)
    setParamsText(paramsFor(next))
  }

  const openDialog = () => {
    setFormError(null)
    setDialogOpen(true)
  }

  const create = async () => {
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
      const response = await authFetch("/api/strategies/definitions", {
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
      toast.success("Strategy definition created")
      setDialogOpen(false)
      setName("")
      setSummary("")
      setThesis("")
      setVisibility("private")
      setFamily("momentum")
      setParamsText(paramsFor("momentum"))
      await load()
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : "Could not create strategy")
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

  return (
    <GlassCard>
      <GlassCardHeader>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <GitFork className="h-4 w-4 text-primary" />
              <GlassCardTitle className="text-lg">My strategy definitions</GlassCardTitle>
              <Badge variant="outline">Definition only</Badge>
            </div>
            <GlassCardDescription>
              First-class strategy identities: name, thesis, family and parameters. Keep them
              private, share an unlisted link, or publish a public profile on the leaderboard.
              Forking a public strategy copies its definition into your workspace — it never
              deploys or places orders.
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
            <Button size="sm" className="gap-2" onClick={openDialog}>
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
              </Link>
              .
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {definitions.map((definition) => (
              <div
                key={definition.id}
                className="rounded-lg border border-border/60 bg-background/40 p-4"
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
                    </div>
                    {definition.summary && (
                      <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                        {definition.summary}
                      </p>
                    )}
                    <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                      /strategy/{definition.slug} · {definition.forks} fork
                      {definition.forks === 1 ? "" : "s"} · updated{" "}
                      {definition.updatedAt.slice(0, 10)}
                    </p>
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
            ))}
          </div>
        )}
      </GlassCardContent>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>New strategy definition</DialogTitle>
            <DialogDescription>
              A definition stores metadata and parameters only. It starts private, is not
              deployed, and does not place orders. Parameter bounds are clamped to the paper
              runtime ranges.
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
            <div className="grid gap-3 sm:grid-cols-2">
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
              <label className="mb-1 block text-xs text-muted-foreground" htmlFor="def-params">
                Parameters (JSON)
              </label>
              <Textarea
                id="def-params"
                value={paramsText}
                onChange={(event) => setParamsText(event.target.value)}
                rows={8}
                className="font-mono text-xs"
              />
            </div>
            {formError && <p className="text-sm text-red-400">{formError}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
                Cancel
              </Button>
              <Button onClick={() => void create()} disabled={saving}>
                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Create definition
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </GlassCard>
  )
}
