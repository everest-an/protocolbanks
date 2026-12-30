"use client"

import { useEffect, useState, useCallback } from "react"
import Link from "next/link"
import {
  Search,
  Share2,
  Check,
  ShieldCheck,
  Eye,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownRight,
  SlidersHorizontal,
  RotateCcw,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { tradefiClient } from "@/lib/tradefi/client"
import type {
  Leader,
  Strategy,
  StrategyKind,
  StrategyRisk,
  StrategySort,
  StrategyWindow,
} from "@/lib/tradefi/types"
import {
  formatAuthorName,
  formatBps,
  formatDateOnly,
  formatDays,
  formatUtcTimestamp,
  isStaleTimestamp,
  pnlDirection,
  riskLabel,
  sourceLabel,
  asArray,
} from "@/lib/tradefi/format"

export default function InvestDiscoverPage() {
  const [kind, setKind] = useState<StrategyKind | "all">("all")
  const [risk, setRisk] = useState<StrategyRisk | "all">("all")
  const [minDays, setMinDays] = useState<number>(0)
  const [maxDrawdownBps, setMaxDrawdownBps] = useState<number>(0)
  const [windowRange, setWindowRange] = useState<StrategyWindow>("30d")
  const [sort, setSort] = useState<StrategySort>("drawdown")
  const [query, setQuery] = useState("")

  const [strategies, setStrategies] = useState<Strategy[]>([])
  const [leaders, setLeaders] = useState<Leader[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [sRes, lRes] = await Promise.all([
        tradefiClient.listStrategies({
          kind,
          risk,
          minDays: minDays || undefined,
          maxDrawdownBps: maxDrawdownBps || undefined,
          q: query || undefined,
          window: windowRange,
          sort,
        }),
        tradefiClient.listLeaders(),
      ])
      setStrategies(asArray(sRes.data.items))
      setLeaders(lRes.data.items)
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载策略广场失败，请稍后重试。")
    } finally {
      setLoading(false)
    }
  }, [kind, risk, minDays, maxDrawdownBps, query, windowRange, sort])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const resetFilters = () => {
    setKind("all")
    setRisk("all")
    setMinDays(0)
    setMaxDrawdownBps(0)
    setWindowRange("30d")
    setSort("drawdown")
    setQuery("")
  }

  const copyShareLink = async (strategyId: string) => {
    const origin = typeof window !== "undefined" ? window.location.origin : ""
    const url = `${origin}/invest/strategies/${strategyId}?source=share&ref=plaza_share`
    try {
      await navigator.clipboard.writeText(url)
      setCopiedId(strategyId)
      setTimeout(() => setCopiedId(null), 1800)
    } catch {
      setCopiedId(strategyId)
      setTimeout(() => setCopiedId(null), 1800)
    }
  }

  const watchOnlyAddresses = leaders.filter((l) => !l.verified)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6F6B64] dark:text-muted-foreground">
            [ tradefi · copy-trading &amp; quant plaza ]
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            策略与带单发现广场
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#6F6B64] dark:text-muted-foreground">
            按风险、回撤与运行时长筛选；回测、模拟与测试网样本分开标注，绝不混排冒充实盘。
          </p>
        </div>

        {/* Dual View Switcher: Rules vs Authorized Leaders */}
        <div
          role="tablist"
          aria-label="策略类型视图"
          className="inline-flex rounded-lg border border-[#E4E2DD] dark:border-border bg-white dark:bg-card p-1 self-start sm:self-auto"
        >
          {(
            [
              { id: "all", label: "全部" },
              { id: "rules", label: "量化策略" },
              { id: "leader", label: "已授权交易员" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={kind === tab.id}
              data-testid={`discover-tab-${tab.id}`}
              onClick={() => setKind(tab.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors min-h-[36px] ${
                kind === tab.id
                  ? "bg-neutral-900 text-white dark:bg-primary dark:text-primary-foreground"
                  : "text-[#6F6B64] dark:text-muted-foreground hover:text-foreground"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Filter & Sort Panel */}
      <section className="rounded-lg border border-[#E4E2DD] dark:border-border bg-white dark:bg-card p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-[#6F6B64] absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索策略名称、编号或已授权作者…"
              aria-label="搜索策略"
              data-testid="discover-search-input"
              className="pl-9 bg-[#F7F6F3] dark:bg-secondary/40 border-[#E4E2DD] dark:border-border"
            />
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
            <select
              aria-label="风险等级筛选"
              data-testid="discover-filter-risk"
              value={risk}
              onChange={(e) => setRisk(e.target.value as StrategyRisk | "all")}
              className="h-10 rounded-md border border-[#E4E2DD] dark:border-border bg-[#F7F6F3] dark:bg-secondary/40 px-2.5 text-xs text-foreground"
            >
              <option value="all">风险：全部</option>
              <option value="low">低风险 (Low)</option>
              <option value="medium">中风险 (Medium)</option>
              <option value="high">高风险 (High)</option>
            </select>

            <select
              aria-label="运行时长筛选"
              data-testid="discover-filter-days"
              value={minDays}
              onChange={(e) => setMinDays(Number(e.target.value))}
              className="h-10 rounded-md border border-[#E4E2DD] dark:border-border bg-[#F7F6F3] dark:bg-secondary/40 px-2.5 text-xs text-foreground"
            >
              <option value={0}>时长：不限</option>
              <option value={30}>≥ 30 天</option>
              <option value={60}>≥ 60 天</option>
              <option value={90}>≥ 90 天</option>
            </select>

            <select
              aria-label="最大回撤上限"
              data-testid="discover-filter-drawdown"
              value={maxDrawdownBps}
              onChange={(e) => setMaxDrawdownBps(Number(e.target.value))}
              className="h-10 rounded-md border border-[#E4E2DD] dark:border-border bg-[#F7F6F3] dark:bg-secondary/40 px-2.5 text-xs text-foreground"
            >
              <option value={0}>最大回撤：不限</option>
              <option value={500}>≤ 5.00%</option>
              <option value={1000}>≤ 10.00%</option>
              <option value={1500}>≤ 15.00%</option>
            </select>

            <select
              aria-label="统计窗口"
              data-testid="discover-filter-window"
              value={windowRange}
              onChange={(e) => setWindowRange(e.target.value as StrategyWindow)}
              className="h-10 rounded-md border border-[#E4E2DD] dark:border-border bg-[#F7F6F3] dark:bg-secondary/40 px-2.5 text-xs text-foreground"
            >
              <option value="7d">7 日窗口</option>
              <option value="30d">30 日窗口</option>
              <option value="90d">90 日窗口</option>
            </select>

            <select
              aria-label="排序方式"
              data-testid="discover-sort-select"
              value={sort}
              onChange={(e) => setSort(e.target.value as StrategySort)}
              className="col-span-2 sm:col-span-1 h-10 rounded-md border border-[#E4E2DD] dark:border-border bg-[#F7F6F3] dark:bg-secondary/40 px-2.5 text-xs font-medium text-foreground"
            >
              <option value="drawdown">排序：最大回撤升序（默认）</option>
              <option value="age">排序：运行时长降序</option>
              <option value="netReturn">排序：窗口净收益降序</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6F6B64] dark:text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <SlidersHorizontal className="h-3 w-3" />
            <span>推荐排序不读取平台收入；缺失窗口数据的策略一律排在末位并显示 “--”。</span>
          </div>
          {(kind !== "all" || risk !== "all" || minDays > 0 || maxDrawdownBps > 0 || query) && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-foreground hover:underline font-medium"
            >
              <RotateCcw className="h-3 w-3" />
              重置筛选
            </button>
          )}
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/30 p-4 flex items-center justify-between gap-3 text-sm text-red-800 dark:text-red-300"
        >
          <span>{error}</span>
          <Button type="button" size="sm" variant="outline" onClick={() => void loadData()}>
            重试
          </Button>
        </div>
      )}

      {/* Strategy List */}
      {loading ? (
        <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-52 rounded-lg border border-[#E4E2DD] bg-white animate-pulse" />
          ))}
        </div>
      ) : strategies.length === 0 ? (
        <div
          data-testid="discover-empty-state"
          className="rounded-lg border border-dashed border-[#E4E2DD] dark:border-border bg-white dark:bg-card p-10 text-center space-y-3"
        >
          <p className="text-base font-medium text-foreground">没有符合当前筛选条件的策略</p>
          <p className="text-xs text-[#6F6B64] dark:text-muted-foreground">
            可以放宽最大回撤或运行时长门槛，或清空搜索关键词后重试。
          </p>
          <Button type="button" variant="outline" size="sm" onClick={resetFilters} data-testid="discover-reset-btn">
            <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
            清空全部筛选
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 grid-cols-1 lg:grid-cols-2" data-testid="discover-strategy-list">
          {strategies.map((s) => {
            const riskInfo = riskLabel(s.risk)
            const retDir = pnlDirection(s.netReturnBps)
            const stale = isStaleTimestamp(s.updatedAt)

            return (
              <article
                key={s.id}
                data-testid={`strategy-card-${s.id}`}
                className="rounded-lg border border-[#E4E2DD] dark:border-border bg-white dark:bg-card p-5 flex flex-col justify-between gap-4 hover:border-neutral-400 dark:hover:border-primary/50 transition-colors"
              >
                <div className="space-y-3">
                  {/* Top Badges */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                      <span className="px-2 py-0.5 rounded bg-[#F7F6F3] dark:bg-secondary text-foreground">
                        {s.kind === "rules" ? "量化策略" : "已授权交易员"}
                      </span>
                      <span className="px-2 py-0.5 rounded border border-[#E4E2DD] dark:border-border text-[#6F6B64] dark:text-muted-foreground">
                        {sourceLabel(s.source)}
                      </span>
                      <span className="text-[#6F6B64] dark:text-muted-foreground">{s.revisionId || "暂无版本"}</span>
                    </div>

                    <span
                      data-testid={`strategy-risk-${s.id}`}
                      className={`text-[11px] font-medium px-2 py-0.5 rounded border ${
                        riskInfo.tone === "ok"
                          ? "bg-emerald-50 text-[#1F7A4D] border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900"
                          : riskInfo.tone === "warn"
                            ? "bg-amber-50 text-[#8A6116] border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900"
                            : riskInfo.tone === "danger"
                              ? "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900"
                              : "bg-neutral-100 text-[#6F6B64] border-neutral-200 dark:bg-secondary dark:text-muted-foreground dark:border-border"
                      }`}
                    >
                      {riskInfo.label}
                    </span>
                  </div>

                  {/* Title & Author */}
                  <div>
                    <Link
                      href={`/invest/strategies/${s.id}`}
                      className="text-base font-bold text-foreground hover:text-primary transition-colors"
                    >
                      {s.name}
                    </Link>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#6F6B64] dark:text-muted-foreground">
                      <span className="inline-flex items-center gap-1 text-foreground font-medium">
                        {s.leaderVerified !== false && Boolean(s.leaderName || s.leaderId) && (
                          <ShieldCheck className="h-3.5 w-3.5 text-[#1F7A4D] dark:text-emerald-400" />
                        )}
                        {formatAuthorName(s.leaderName, s.leaderId)}
                      </span>
                      <span>·</span>
                      <span>起始 {formatDateOnly(s.startedAt)}</span>
                      {stale && (
                        <span className="inline-flex items-center gap-1 text-[#8A6116] dark:text-amber-400 font-medium">
                          <AlertTriangle className="h-3 w-3" />
                          数据超过 24h 未更新
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Risk Reason */}
                  <p className="text-xs text-[#6F6B64] dark:text-muted-foreground leading-relaxed">
                    {s.reason ? `说明：${s.reason}` : s.riskSummary || "暂无风险说明数据"}
                  </p>

                  {/* Metrics Grid (Drawdown First!) */}
                  <div className="grid grid-cols-3 gap-3 rounded-md bg-[#F7F6F3] dark:bg-secondary/40 p-3">
                    <div>
                      <div className="text-[11px] text-[#6F6B64] dark:text-muted-foreground">最差回撤</div>
                      <div
                        data-testid={`strategy-dd-${s.id}`}
                        className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#8A6116] dark:text-amber-400"
                      >
                        {s.maxDrawdownBps !== null && s.maxDrawdownBps !== undefined ? `-${formatBps(s.maxDrawdownBps)}` : "--"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#6F6B64] dark:text-muted-foreground">
                        {windowRange} 净收益
                      </div>
                      <div
                        data-testid={`strategy-ret-${s.id}`}
                        className={`mt-0.5 inline-flex items-center gap-0.5 font-mono text-sm font-bold tabular-nums ${
                          retDir === "up"
                            ? "text-[#1F7A4D] dark:text-emerald-400"
                            : retDir === "down"
                              ? "text-red-700 dark:text-red-400"
                              : "text-[#6F6B64] dark:text-muted-foreground"
                        }`}
                      >
                        {retDir === "up" && <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />}
                        {retDir === "down" && <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />}
                        <span>{formatBps(s.netReturnBps, { signed: true })}</span>
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#6F6B64] dark:text-muted-foreground">运行时长</div>
                      <div
                        data-testid={`strategy-days-${s.id}`}
                        className="mt-0.5 font-mono text-sm font-medium tabular-nums text-foreground"
                      >
                        {formatDays(s.days)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E4E2DD] dark:border-border">
                  <span className="font-mono text-[10px] text-[#6F6B64] dark:text-muted-foreground">
                    更新 {formatUtcTimestamp(s.updatedAt)}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void copyShareLink(s.id)}
                      data-testid={`share-btn-${s.id}`}
                      className="h-9 px-2.5 text-xs"
                    >
                      {copiedId === s.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 mr-1 text-[#1F7A4D]" />
                          已复制
                        </>
                      ) : (
                        <>
                          <Share2 className="h-3.5 w-3.5 mr-1" />
                          分享
                        </>
                      )}
                    </Button>
                    <Button
                      asChild
                      size="sm"
                      className="h-9 bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-primary dark:text-primary-foreground text-xs"
                    >
                      <Link href={`/invest/strategies/${s.id}`}>查看信用档案</Link>
                    </Button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* Watch-only Public Addresses (Explicitly Separated from Authorized Leaders) */}
      {watchOnlyAddresses.length > 0 && (
        <section
          data-testid="watch-only-addresses-section"
          className="rounded-lg border border-dashed border-[#E4E2DD] dark:border-border bg-white/70 dark:bg-card/60 p-4 space-y-3"
        >
          <div className="flex items-center gap-2">
            <Eye className="h-4 w-4 text-[#6F6B64]" />
            <h2 className="text-sm font-bold text-foreground">公开观察地址（未获授权 · 非带单员）</h2>
          </div>
          <p className="text-xs text-[#6F6B64] dark:text-muted-foreground">
            根据合规与商业规则，公开链上地址仅作行情与风格观察，不标注为带单员，不开放模拟跟单。
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {watchOnlyAddresses.map((addr) => (
              <div
                key={addr.id}
                className="rounded-md border border-[#E4E2DD] dark:border-border bg-[#F7F6F3] dark:bg-secondary/40 p-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="font-mono text-xs font-medium text-foreground truncate">
                    {addr.displayName}
                  </div>
                  <div className="text-[11px] text-[#6F6B64] dark:text-muted-foreground mt-0.5">
                    {addr.watchOnlyNote}
                  </div>
                </div>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-neutral-200 dark:bg-secondary text-[#4B4740] dark:text-muted-foreground shrink-0">
                  仅观察 · 不可跟单
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
