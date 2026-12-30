"use client"

import { useEffect, useState, useCallback } from "react"
import Link from "next/link"
import {
  Plus,
  Rocket,
  Share2,
  Check,
  GitBranch,
  ReceiptText,
  AlertTriangle,
  ShieldCheck,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { tradefiClient } from "@/lib/tradefi/client"
import { TradefiApiError } from "@/lib/tradefi/mock-adapter"
import type { Leader, Strategy, StrategyKind } from "@/lib/tradefi/types"
import { formatCreatorStrategiesHeading, formatUtcTimestamp } from "@/lib/tradefi/format"

export default function InvestCreatorPage() {
  const [leader, setLeader] = useState<Leader | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  // New strategy draft form
  const [name, setName] = useState("")
  const [kind, setKind] = useState<StrategyKind>("rules")
  const [signalSourceId, setSignalSourceId] = useState("auto")
  const [thesis, setThesis] = useState("")
  const [lossScenario, setLossScenario] = useState("")
  const [createBusy, setCreateBusy] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [createSuccess, setCreateSuccess] = useState<string | null>(null)

  // Revision & Publish state
  const [editingStrategy, setEditingStrategy] = useState<Strategy | null>(null)
  const [revThesis, setRevThesis] = useState("")
  const [revLoss, setRevLoss] = useState("")
  const [actionBusyId, setActionBusyId] = useState<string | null>(null)
  const [actionMsg, setActionMsg] = useState<string | null>(null)
  const [actionErr, setActionErr] = useState<string | null>(null)

  const loadCreator = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      if (tradefiClient.isMockMode()) {
        const res = await tradefiClient.getLeader("ldr-alpha-desk")
        setLeader(res.data)
      } else {
        const res = await tradefiClient.listMyStrategies()
        setLeader({
          id: "me",
          displayName: null,
          verified: true,
          strategies: res.data.items,
        })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载作者工作台失败。")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadCreator()
  }, [loadCreator])

  const handleCreateDraft = async (e: React.FormEvent) => {
    e.preventDefault()
    setCreateError(null)
    setCreateSuccess(null)
    if (!name.trim() || !thesis.trim() || !lossScenario.trim()) {
      setCreateError("请完整填写策略名称、规则说明和典型亏损情景。")
      return
    }
    setCreateBusy(true)
    try {
      const res = await tradefiClient.createStrategy({
        name,
        kind,
        thesis,
        lossScenario,
        signalSourceId,
      })
      if (!res?.data?.id || !res?.data?.revisionId) {
        throw new Error("服务端未返回有效的策略草稿信息，创建未生效。")
      }
      setCreateSuccess(
        `草稿创建成功：${res.data.id}（${res.data.revisionId} / v${res.data.version}）。发布前不会出现在公开广场。`,
      )
      setName("")
      setThesis("")
      setLossScenario("")
      await loadCreator()
    } catch (err) {
      if (err instanceof TradefiApiError) {
        setCreateError(`[HTTP ${err.status} · ${err.code}] ${err.message}`)
      } else {
        setCreateError(err instanceof Error ? err.message : "创建策略草稿失败。")
      }
    } finally {
      setCreateBusy(false)
    }
  }

  const handleCreateRevision = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingStrategy) return
    setActionErr(null)
    setActionMsg(null)
    setActionBusyId(editingStrategy.id)
    try {
      const res = await tradefiClient.createRevision(editingStrategy.id, {
        expectedVersion: editingStrategy.version ?? 1,
        thesis: revThesis,
        lossScenario: revLoss,
      })
      if (!res?.data?.revisionId) {
        throw new Error("服务端未返回有效的版本编号，生成未生效。")
      }
      setActionMsg(
        `新版本草稿已生成：${res.data.revisionId}（v${res.data.version}）。点击「发布版本」后生效，旧跟随不会自动迁移。`,
      )
      setEditingStrategy(null)
      await loadCreator()
    } catch (err) {
      if (err instanceof TradefiApiError) {
        setActionErr(`[HTTP ${err.status} · ${err.code}] ${err.message}`)
      } else {
        setActionErr(err instanceof Error ? err.message : "生成新版本失败。")
      }
    } finally {
      setActionBusyId(null)
    }
  }

  const handlePublish = async (s: Strategy) => {
    setActionErr(null)
    setActionMsg(null)
    if (!s.revisionId) {
      setActionErr("该策略暂无可发布的有效版本编号。")
      return
    }
    setActionBusyId(s.id)
    try {
      const res = await tradefiClient.publishStrategy(s.id, {
        expectedVersion: s.version ?? 1,
        revisionId: s.revisionId,
      })
      if (!res?.data?.revisionId) {
        throw new Error("服务端未确认发布结果，发布未生效。")
      }
      setActionMsg(
        `已发布 ${s.name}（${res.data.revisionId} / v${res.data.version}）。既有跟随仍绑定原版本，不会自动迁移。`,
      )
      await loadCreator()
    } catch (err) {
      if (err instanceof TradefiApiError) {
        setActionErr(`[HTTP ${err.status} · ${err.code}] ${err.message}`)
      } else {
        setActionErr(err instanceof Error ? err.message : "发布失败。")
      }
    } finally {
      setActionBusyId(null)
    }
  }

  const copyShareUrl = async (id: string) => {
    const origin = typeof window !== "undefined" ? window.location.origin : ""
    const url = `${origin}/invest/strategies/${id}?source=share&ref=creator_desk`
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      // ignore
    }
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 1800)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6F6B64]">
            [ tradefi · creator studio &amp; revisions ]
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            作者发布与版本管理
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#6F6B64]">
            管理已核验信号源的策略版本、公开分享链接与本人归属分润账单；更新版本不会自动迁移旧跟随。
          </p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href="/invest/statements">
            <ReceiptText className="h-3.5 w-3.5 mr-1.5" />
            查看我的分润账单
          </Link>
        </Button>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {actionMsg && (
        <div
          data-testid="creator-action-msg"
          className="rounded-lg border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 p-3.5 text-xs text-[#1F7A4D] dark:text-emerald-300"
        >
          {actionMsg}
        </div>
      )}

      {actionErr && (
        <div
          role="alert"
          data-testid="creator-action-err"
          className="rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/30 p-3.5 text-xs text-red-800 dark:text-red-300"
        >
          {actionErr}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Existing Strategies & Versions */}
        <section className="lg:col-span-7 space-y-3 min-w-0">
          <div className="flex items-center justify-between">
            <h2
              data-testid="creator-strategies-heading"
              className="text-base font-bold text-foreground flex items-center gap-1.5"
            >
              <ShieldCheck className="h-4 w-4 text-[#1F7A4D]" />
              {formatCreatorStrategiesHeading(leader?.displayName)}
            </h2>
            <span className="font-mono text-xs text-[#6F6B64]">
              {Array.isArray(leader?.strategies) ? (leader?.strategies?.length ?? 0) : 0} 个策略
            </span>
          </div>

          {loading ? (
            <div className="h-48 rounded-xl border border-[#E4E2DD] bg-white animate-pulse" />
          ) : (
            <div className="space-y-3" data-testid="creator-strategy-list">
              {(Array.isArray(leader?.strategies) ? (leader?.strategies ?? []) : []).map((s) => (
                <div
                  key={s.id}
                  data-testid={`creator-strategy-${s.id}`}
                  className="rounded-xl border border-[#E4E2DD] dark:border-border bg-white dark:bg-card p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                        <span
                          className={`px-2 py-0.5 rounded font-sans font-medium ${
                            s.status === "published"
                              ? "bg-emerald-50 text-[#1F7A4D]"
                              : "bg-amber-50 text-[#8A6116]"
                          }`}
                        >
                          {s.status === "published" ? "已发布" : "草稿"}
                        </span>
                        <span className="text-[#6F6B64]">{s.revisionId || "暂无版本"} · v{s.version ?? 1}</span>
                      </div>
                      <h3 className="mt-1 text-sm font-bold text-foreground">{s.name}</h3>
                      <p className="text-[11px] font-mono text-[#6F6B64] mt-0.5">
                        ID: {s.id} · 更新 {formatUtcTimestamp(s.updatedAt)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs"
                        onClick={() => {
                          setEditingStrategy(s)
                          setRevThesis("更新 BTC/USDT 现货动量过滤阈值，降低震荡期换手磨损。")
                          setRevLoss("极端单边行情中可能错过部分涨幅，震荡期仍有小幅止损磨损。")
                        }}
                      >
                        <GitBranch className="h-3.5 w-3.5 mr-1" />
                        新建版本
                      </Button>
                      {s.status !== "published" && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={actionBusyId === s.id}
                          data-testid={`publish-btn-${s.id}`}
                          onClick={() => void handlePublish(s)}
                          className="h-8 text-xs bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-primary"
                        >
                          <Rocket className="h-3.5 w-3.5 mr-1" />
                          发布版本
                        </Button>
                      )}
                      {s.status === "published" && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs"
                          onClick={() => void copyShareUrl(s.id)}
                        >
                          {copiedId === s.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 mr-1 text-[#1F7A4D]" />
                              已复制
                            </>
                          ) : (
                            <>
                              <Share2 className="h-3.5 w-3.5 mr-1" />
                              分享链接
                            </>
                          )}
                        </Button>
                      )}
                    </div>
                  </div>

                  {editingStrategy?.id === s.id && (
                    <form
                      onSubmit={handleCreateRevision}
                      className="pt-3 border-t border-[#E4E2DD] dark:border-border space-y-2.5"
                    >
                      <div className="text-xs font-medium text-foreground">
                        提交新版本（基于 expectedVersion = {s.version ?? 1}）
                      </div>
                      <Textarea
                        value={revThesis}
                        onChange={(e) => setRevThesis(e.target.value)}
                        rows={2}
                        placeholder="新版本规则说明"
                        className="text-xs"
                      />
                      <Textarea
                        value={revLoss}
                        onChange={(e) => setRevLoss(e.target.value)}
                        rows={2}
                        placeholder="新版本典型亏损情景"
                        className="text-xs"
                      />
                      <div className="flex justify-end gap-2">
                        <Button type="button" variant="outline" size="sm" onClick={() => setEditingStrategy(null)}>
                          取消
                        </Button>
                        <Button type="submit" size="sm" disabled={actionBusyId === s.id}>
                          保存版本草稿
                        </Button>
                      </div>
                    </form>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Right: Create New Strategy Draft */}
        <aside className="lg:col-span-5 min-w-0">
          <form
            onSubmit={handleCreateDraft}
            data-testid="creator-new-strategy-form"
            className="rounded-xl border border-[#E4E2DD] dark:border-border bg-white dark:bg-card p-5 space-y-3.5"
          >
            <div>
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#6F6B64]">
                [ new strategy draft ]
              </p>
              <h2 className="mt-0.5 text-lg font-bold text-foreground">新建策略草稿</h2>
            </div>

            <div>
              <label htmlFor="strat-name" className="block text-xs font-medium mb-1">
                策略名称
              </label>
              <Input
                id="strat-name"
                data-testid="input-creator-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：BTC Trend Guard v2"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="strat-kind" className="block text-xs font-medium mb-1">
                  类型
                </label>
                <select
                  id="strat-kind"
                  value={kind}
                  onChange={(e) => setKind(e.target.value as StrategyKind)}
                  className="h-10 w-full rounded-md border border-[#E4E2DD] dark:border-border bg-background px-2.5 text-xs"
                >
                  <option value="rules">量化策略 (rules)</option>
                  <option value="leader">真人带单 (leader)</option>
                </select>
              </div>
              <div>
                <label htmlFor="strat-source" className="block text-xs font-medium mb-1">
                  信号源 ID（auto = 使用本人纸面信号源）
                </label>
                <Input
                  id="strat-source"
                  data-testid="input-creator-source"
                  value={signalSourceId}
                  onChange={(e) => setSignalSourceId(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div>
              <label htmlFor="strat-thesis" className="block text-xs font-medium mb-1">
                策略逻辑摘要 (thesis)
              </label>
              <Textarea
                id="strat-thesis"
                data-testid="input-creator-thesis"
                value={thesis}
                onChange={(e) => setThesis(e.target.value)}
                rows={2}
                placeholder="说明 BTC/USDT 现货仓位调整规则与适用行情…"
              />
            </div>

            <div>
              <label htmlFor="strat-loss" className="block text-xs font-medium mb-1">
                风险原因与典型亏损情景 (lossScenario)
              </label>
              <Textarea
                id="strat-loss"
                data-testid="input-creator-loss"
                value={lossScenario}
                onChange={(e) => setLossScenario(e.target.value)}
                rows={2}
                placeholder="必须明确披露何种行情会导致回撤或亏损…"
              />
            </div>

            {createError && (
              <div
                role="alert"
                data-testid="creator-create-error"
                className="rounded-md border border-red-300 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-800 dark:text-red-300 flex items-start gap-2"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{createError}</span>
              </div>
            )}

            {createSuccess && (
              <div
                data-testid="creator-create-success"
                className="rounded-md border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 p-3 text-xs text-[#1F7A4D] dark:text-emerald-300"
              >
                {createSuccess}
              </div>
            )}

            <Button
              type="submit"
              disabled={createBusy}
              data-testid="btn-creator-submit"
              className="w-full bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-primary"
            >
              <Plus className="h-4 w-4 mr-1.5" />
              {createBusy ? "提交中…" : "创建策略草稿"}
            </Button>

            <p className="text-[11px] text-[#6F6B64]">
              提示：若填写未核验来源（如 <span className="font-mono">unverified-src</span>），服务端将返回 403 拒绝创建。
            </p>
          </form>
        </aside>
      </div>
    </div>
  )
}
