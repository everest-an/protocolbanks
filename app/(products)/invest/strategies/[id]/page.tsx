"use client"

import { useEffect, useState, useCallback } from "react"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import {
  ArrowLeft,
  ShieldCheck,
  AlertTriangle,
  Clock,
  Share2,
  Check,
  ArrowUpRight,
  ArrowDownRight,
  Info,
  RefreshCw,
} from "lucide-react"
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { tradefiClient } from "@/lib/tradefi/client"
import { isTradefiMockEnabled, TradefiApiError } from "@/lib/tradefi/mock-adapter"
import { trackTradefiEvent } from "@/lib/tradefi/telemetry"
import type {
  FollowPreview,
  Portfolio,
  StrategyDetail,
  StrategyWindow,
} from "@/lib/tradefi/types"
import {
  formatAuthorName,
  formatBps,
  formatDateOnly,
  formatFeeBps,
  formatUsdt,
  formatUtcTimestamp,
  isStaleTimestamp,
  pnlDirection,
  riskLabel,
  sourceLabel,
} from "@/lib/tradefi/format"

export default function StrategyDetailPage() {
  const params = useParams<{ id: string }>()
  const searchParams = useSearchParams()
  const router = useRouter()
  const strategyId = params?.id || ""
  const channelRef = searchParams.get("ref")
  const sourceParam = searchParams.get("source")

  const [windowRange, setWindowRange] = useState<StrategyWindow>("30d")
  const [strategy, setStrategy] = useState<StrategyDetail | null>(null)
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  // Follow configuration state (exact API.md FollowConfig fields)
  const [budget, setBudget] = useState("1000.000000")
  const [maxOrder, setMaxOrder] = useState("200.000000")
  const [maxPosition, setMaxPosition] = useState("1000.000000")
  const [maxSlippageBps, setMaxSlippageBps] = useState("30")
  const [lossLimitBps, setLossLimitBps] = useState("1000")
  const [simulateExpired, setSimulateExpired] = useState(false)

  // Preview & confirmation state
  const [preview, setPreview] = useState<FollowPreview | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [confirmLoading, setConfirmLoading] = useState(false)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [createdFollowId, setCreatedFollowId] = useState<string | null>(null)

  const mockEnabled = isTradefiMockEnabled()

  const loadData = useCallback(async () => {
    if (!strategyId) return
    setLoading(true)
    setError(null)
    setNotFound(false)
    try {
      const [sRes, pRes] = await Promise.all([
        tradefiClient.getStrategy(strategyId, windowRange),
        tradefiClient.getPortfolio().catch(() => null),
      ])
      setStrategy(sRes.data)
      if (pRes) setPortfolio(pRes.data)
    } catch (err) {
      if (err instanceof TradefiApiError && err.status === 404) {
        setNotFound(true)
      } else {
        setError(err instanceof Error ? err.message : "加载策略详情失败，请稍后重试。")
      }
    } finally {
      setLoading(false)
    }
  }, [strategyId, windowRange])

  useEffect(() => {
    void loadData()
  }, [loadData])

  // Record consent-gated telemetry (share_open / detail_view)
  useEffect(() => {
    if (!strategy) return
    const ver = strategy.revisionId || "unknown"
    if (sourceParam === "share" || channelRef) {
      trackTradefiEvent({
        type: "share_open",
        source: channelRef || "share_link",
        strategyVersion: ver,
        dedupeKey: `share_${strategy.id}_${ver}`,
      })
    }
    trackTradefiEvent({
      type: "detail_view",
      source: channelRef || sourceParam || "direct",
      strategyVersion: ver,
      dedupeKey: `detail_${strategy.id}_${ver}`,
    })
  }, [strategy, sourceParam, channelRef])

  // Any config mutation MUST invalidate existing preview so user must recompute!
  const invalidatePreview = () => {
    if (preview) {
      setPreview(null)
      setTermsAccepted(false)
      setConfirmError(null)
    }
  }

  const handlePreview = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!strategy) return
    if (!strategy.revisionId) {
      setPreview(null)
      setPreviewError("该策略暂无可跟随的有效版本（revisionId 缺失），暂不可发起模拟跟随。")
      return
    }
    setPreviewLoading(true)
    setPreviewError(null)
    setConfirmError(null)
    setTermsAccepted(false)

    try {
      const res = await tradefiClient.previewFollow(
        {
          revisionId: strategy.revisionId,
          budget,
          symbol: "BTC/USDT",
          maxOrder,
          maxPosition,
          maxSlippageBps: Number(maxSlippageBps),
          lossLimitBps: Number(lossLimitBps),
          entry: "next_signal",
        },
        mockEnabled ? { simulateExpired } : undefined,
      )
      setPreview(res.data)
    } catch (err) {
      setPreview(null)
      if (err instanceof TradefiApiError && (err.status === 503 || err.code === "SIMULATION_UNAVAILABLE")) {
        setPreviewError(
          `模拟执行服务暂不可用（503 ${err.code}）：未能生成费用预览，本次操作未生效，请稍后重试。${err.message ? `（${err.message}）` : ""}`,
        )
      } else {
        setPreviewError(err instanceof Error ? err.message : "预算与费用预览失败。")
      }
    } finally {
      setPreviewLoading(false)
    }
  }

  const handleConfirmFollow = async () => {
    if (!preview || !strategy) return
    setConfirmError(null)
    setCreatedFollowId(null)
    if (!termsAccepted) {
      setConfirmError("请先勾选确认风险披露与费用条款；拒绝确认不会启用跟随。")
      return
    }
    setConfirmLoading(true)
    try {
      const res = await tradefiClient.createFollow({
        previewId: preview.previewId,
        acceptedTermsVersion: preview.termsVersion,
        channelRef,
        strategyId: strategy.id,
      })
      if (!res?.data?.id) {
        setConfirmError("服务端未返回有效的跟随编号，本次模拟跟单未生效，请稍后重试。")
        return
      }
      trackTradefiEvent({
        type: "paper_follow",
        source: channelRef || "direct",
        strategyVersion: strategy.revisionId || "unknown",
      })
      setCreatedFollowId(res.data.id)
      router.push(`/invest/follows/${res.data.id}`)
    } catch (err) {
      setCreatedFollowId(null)
      if (err instanceof TradefiApiError && (err.status === 503 || err.code === "SIMULATION_UNAVAILABLE")) {
        setConfirmError(
          `模拟执行服务暂不可用（503 ${err.code}）：本次模拟跟单未生效，未创建跟随记录，请稍后重试。${err.message ? `（${err.message}）` : ""}`,
        )
      } else {
        setConfirmError(err instanceof Error ? err.message : "确认创建模拟跟随失败。")
      }
    } finally {
      setConfirmLoading(false)
    }
  }

  const handleDeclinePreview = () => {
    setPreview(null)
    setTermsAccepted(false)
    setConfirmError("已取消本次预览，未创建任何跟随，也未扣减模拟预算。")
  }

  const copyShareUrl = async () => {
    const origin = typeof window !== "undefined" ? window.location.origin : ""
    const url = `${origin}/invest/strategies/${strategyId}?source=share&ref=${channelRef || "author_share"}`
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      // ignore clipboard errors
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 rounded bg-neutral-200 dark:bg-secondary animate-pulse" />
        <div className="h-72 rounded-xl border border-[#E4E2DD] bg-white dark:bg-card animate-pulse" />
      </div>
    )
  }

  if (notFound) {
    return (
      <div
        data-testid="strategy-404"
        className="rounded-xl border border-[#E4E2DD] dark:border-border bg-white dark:bg-card p-10 text-center space-y-3"
      >
        <p className="font-mono text-xs text-[#6F6B64]">[ 404 · STRATEGY_NOT_FOUND ]</p>
        <h1 className="text-xl font-bold text-foreground">该策略不存在或尚未公开</h1>
        <p className="text-sm text-[#6F6B64] dark:text-muted-foreground max-w-md mx-auto">
          私有策略草稿或已下线链接不对外展示。您可以返回发现广场浏览已发布策略。
        </p>
        <Button asChild size="sm" className="mt-2">
          <Link href="/invest/discover">返回发现广场</Link>
        </Button>
      </div>
    )
  }

  if (error || !strategy) {
    return (
      <div className="rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/30 p-6 space-y-3">
        <p className="text-sm text-red-800 dark:text-red-300">{error || "无法加载策略详情。"}</p>
        <Button type="button" size="sm" variant="outline" onClick={() => void loadData()}>
          <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
          重试
        </Button>
      </div>
    )
  }

  const riskInfo = riskLabel(strategy.risk)
  const retDir = pnlDirection(strategy.netReturnBps)
  const stale = isStaleTimestamp(strategy.updatedAt)
  const feeDisplay = formatFeeBps(strategy.feeBps)
  const curvePoints = Array.isArray(strategy.curve) ? strategy.curve : []
  const authorName = formatAuthorName(strategy.leaderName, strategy.leaderId)

  return (
    <div className="space-y-6">
      {/* Breadcrumb & Share Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/invest/discover"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6F6B64] hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          返回策略广场
        </Link>
        <div className="flex items-center gap-2">
          {channelRef && (
            <span
              data-testid="share-attribution-pill"
              className="font-mono text-[11px] px-2 py-1 rounded bg-neutral-100 dark:bg-secondary text-[#6F6B64]"
            >
              分享来源归因：{channelRef}
            </span>
          )}
          <Button type="button" variant="outline" size="sm" onClick={() => void copyShareUrl()}>
            {copied ? <Check className="h-3.5 w-3.5 mr-1 text-[#1F7A4D]" /> : <Share2 className="h-3.5 w-3.5 mr-1" />}
            {copied ? "已复制链接" : "分享策略页"}
          </Button>
        </div>
      </div>

      {/* Desktop Two-Column Split: Left = Credit Profile + Curve, Right = Sticky Follow Config */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Credit Profile & Chart */}
        <div className="lg:col-span-7 space-y-5 min-w-0">
          {/* Header Card */}
          <section className="rounded-xl border border-[#E4E2DD] dark:border-border bg-white dark:bg-card p-5 space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
              <span className="px-2 py-0.5 rounded bg-[#F7F6F3] dark:bg-secondary text-foreground">
                {strategy.kind === "rules" ? "量化策略" : "已授权交易员"}
              </span>
              <span
                data-testid="strategy-detail-source"
                className="px-2 py-0.5 rounded border border-[#E4E2DD] dark:border-border text-[#6F6B64]"
              >
                {sourceLabel(strategy.source)}
              </span>
              <span className="px-2 py-0.5 rounded bg-neutral-100 dark:bg-secondary text-foreground">
                版本 {strategy.revisionId || "暂无数据"}{strategy.version != null ? ` (v${strategy.version})` : ""}
              </span>
              <span
                data-testid="strategy-detail-risk"
                className={`px-2 py-0.5 rounded border font-sans font-medium ${
                  riskInfo.tone === "ok"
                    ? "bg-emerald-50 text-[#1F7A4D] border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300"
                    : riskInfo.tone === "warn"
                      ? "bg-amber-50 text-[#8A6116] border-amber-200 dark:bg-amber-950/40 dark:text-amber-300"
                      : riskInfo.tone === "danger"
                        ? "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300"
                        : "bg-neutral-100 text-[#6F6B64] border-neutral-200 dark:bg-secondary dark:text-muted-foreground dark:border-border"
                }`}
              >
                {riskInfo.label}
              </span>
            </div>

            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-foreground" data-testid="strategy-detail-title">
                {strategy.name}
              </h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[#6F6B64] dark:text-muted-foreground">
                <span className="inline-flex items-center gap-1 text-foreground font-medium" data-testid="strategy-detail-author">
                  {strategy.leaderVerified === true && <ShieldCheck className="h-3.5 w-3.5 text-[#1F7A4D]" />}
                  {authorName}{strategy.leaderVerified === true ? "（已核验作者）" : ""}
                </span>
                <span>·</span>
                <span data-testid="strategy-detail-started">起始日期 {formatDateOnly(strategy.startedAt)}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 font-mono" data-testid="strategy-detail-updated">
                  <Clock className="h-3 w-3" />
                  更新 {formatUtcTimestamp(strategy.updatedAt)}
                </span>
              </div>
            </div>

            {stale && (
              <div className="rounded-md border border-amber-300 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-xs text-[#8A6116] dark:text-amber-300 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>数据陈旧提醒：该策略更新时间已超过 24 小时，请在参考曲线时注意时效性。</span>
              </div>
            )}

            {/* Key Metrics Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-[#E4E2DD] dark:border-border">
              <div>
                <div className="text-[11px] text-[#6F6B64]">最差回撤</div>
                <div
                  data-testid="strategy-detail-dd"
                  className="mt-1 font-mono text-lg font-bold tabular-nums text-[#8A6116] dark:text-amber-400"
                >
                  {strategy.maxDrawdownBps !== null && strategy.maxDrawdownBps !== undefined ? `-${formatBps(strategy.maxDrawdownBps)}` : "--"}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#6F6B64]">{windowRange} 净收益</div>
                <div
                  data-testid="strategy-detail-ret"
                  className={`mt-1 inline-flex items-center gap-0.5 font-mono text-lg font-bold tabular-nums ${
                    retDir === "up"
                      ? "text-[#1F7A4D] dark:text-emerald-400"
                      : retDir === "down"
                        ? "text-red-700 dark:text-red-400"
                        : "text-muted-foreground"
                  }`}
                >
                  {retDir === "up" && <ArrowUpRight className="h-4 w-4" aria-hidden="true" />}
                  {retDir === "down" && <ArrowDownRight className="h-4 w-4" aria-hidden="true" />}
                  <span>{formatBps(strategy.netReturnBps, { signed: true })}</span>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#6F6B64]">模拟双边费率</div>
                <div
                  data-testid="strategy-detail-fee"
                  className="mt-1 font-mono text-lg font-medium tabular-nums text-foreground"
                >
                  {feeDisplay.pct}
                  {feeDisplay.bpsLabel && <span className="ml-1 text-xs text-[#6F6B64]">({feeDisplay.bpsLabel})</span>}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#6F6B64]">剩余模拟容量</div>
                <div className="mt-1 font-mono text-sm font-medium tabular-nums text-foreground">
                  {strategy.capacityRemaining ? formatUsdt(strategy.capacityRemaining, { decimals: 0 }) : "暂无数据"}
                </div>
              </div>
            </div>
          </section>

          {/* Net Curve vs Benchmark Chart */}
          <section className="rounded-xl border border-[#E4E2DD] dark:border-border bg-white dark:bg-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-foreground">净值曲线 vs BTC 基准（基数 = 100）</h2>
                <p className="text-xs text-[#6F6B64]">按固定预算净值变化计算，不满窗口不外推</p>
              </div>
              <div className="inline-flex rounded-md border border-[#E4E2DD] dark:border-border p-0.5 bg-[#F7F6F3] dark:bg-secondary/40">
                {(["7d", "30d", "90d"] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    data-testid={`window-btn-${w}`}
                    onClick={() => setWindowRange(w)}
                    className={`px-2.5 py-1 text-xs font-mono rounded transition-colors min-h-[32px] ${
                      windowRange === w
                        ? "bg-neutral-900 text-white dark:bg-primary dark:text-primary-foreground"
                        : "text-[#6F6B64] hover:text-foreground"
                    }`}
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>

            {curvePoints.length < 2 ? (
              <div
                data-testid="strategy-curve-empty"
                className="h-56 rounded-lg border border-dashed border-[#E4E2DD] flex items-center justify-center text-xs text-[#6F6B64] px-4 text-center"
              >
                {strategy.reason || "暂无净值曲线数据（当前窗口数据点不足，不外推或伪造零值曲线）。"}
              </div>
            ) : (
              <div className="h-64 w-full" data-testid="strategy-curve-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={curvePoints} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E4E2DD" />
                    <XAxis dataKey="at" tick={{ fontSize: 11 }} minTickGap={24} />
                    <YAxis domain={["auto", "auto"]} tick={{ fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        fontSize: "12px",
                        borderRadius: "8px",
                        borderColor: "#E4E2DD",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Line
                      type="monotone"
                      dataKey="netIndex"
                      name="策略净值 (扣费后)"
                      stroke="#111111"
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="benchmarkIndex"
                      name="BTC 现货基准"
                      stroke="#8A6116"
                      strokeWidth={1.5}
                      strokeDasharray="4 4"
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          {/* Thesis & Loss Scenario */}
          <section className="rounded-xl border border-[#E4E2DD] dark:border-border bg-white dark:bg-card p-5 space-y-4">
            <div>
              <h2 className="text-sm font-bold text-foreground">策略规则与信号逻辑</h2>
              <p className="mt-1.5 text-sm text-[#4B4740] dark:text-muted-foreground leading-relaxed">
                {strategy.thesis || "暂无策略规则说明数据"}
              </p>
            </div>
            <div className="pt-4 border-t border-[#E4E2DD] dark:border-border">
              <h2 className="text-sm font-bold text-red-700 dark:text-red-400 flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4" />
                风险原因与典型亏损情景
              </h2>
              <p className="mt-1.5 text-sm text-[#4B4740] dark:text-muted-foreground leading-relaxed">
                {strategy.lossScenario || "暂无风险与亏损情景说明数据"}
              </p>
            </div>
          </section>
        </div>

        {/* Right Column: Paper Follow Config -> Preview -> Confirm */}
        <aside className="lg:col-span-5 space-y-4 min-w-0">
          <div className="rounded-xl border border-[#E4E2DD] dark:border-border bg-white dark:bg-card p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-wider text-[#6F6B64]">
                  [ paper follow · 模拟跟随 ]
                </p>
                <h2 className="mt-0.5 text-lg font-bold text-foreground">配置独立模拟预算</h2>
              </div>
              <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-amber-100 text-[#8A6116] dark:bg-amber-950/60 dark:text-amber-300">
                仅首个新信号生效
              </span>
            </div>

            {portfolio && (
              <div className="rounded-md bg-[#F7F6F3] dark:bg-secondary/40 px-3 py-2 flex items-center justify-between text-xs">
                <span className="text-[#6F6B64]">可用模拟余额</span>
                <span className="font-mono font-medium tabular-nums text-foreground" data-testid="available-cash-hint">
                  {formatUsdt(portfolio.availableCash, { decimals: 2 })}
                </span>
              </div>
            )}

            <form onSubmit={handlePreview} className="space-y-3">
              <div>
                <label htmlFor="follow-budget" className="block text-xs font-medium text-foreground mb-1">
                  模拟跟随预算（USDT，原子隔离）
                </label>
                <Input
                  id="follow-budget"
                  data-testid="input-follow-budget"
                  value={budget}
                  onChange={(e) => {
                    setBudget(e.target.value)
                    invalidatePreview()
                  }}
                  inputMode="decimal"
                  className="font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="follow-max-order" className="block text-xs font-medium text-foreground mb-1">
                    单笔限额 (USDT)
                  </label>
                  <Input
                    id="follow-max-order"
                    data-testid="input-max-order"
                    value={maxOrder}
                    onChange={(e) => {
                      setMaxOrder(e.target.value)
                      invalidatePreview()
                    }}
                    inputMode="decimal"
                    className="font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="follow-max-pos" className="block text-xs font-medium text-foreground mb-1">
                    最大持仓上限 (USDT)
                  </label>
                  <Input
                    id="follow-max-pos"
                    data-testid="input-max-position"
                    value={maxPosition}
                    onChange={(e) => {
                      setMaxPosition(e.target.value)
                      invalidatePreview()
                    }}
                    inputMode="decimal"
                    className="font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="follow-slippage" className="block text-xs font-medium text-foreground mb-1">
                    最大滑点容忍 (bps)
                  </label>
                  <Input
                    id="follow-slippage"
                    value={maxSlippageBps}
                    onChange={(e) => {
                      setMaxSlippageBps(e.target.value)
                      invalidatePreview()
                    }}
                    inputMode="numeric"
                    className="font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="follow-loss-limit" className="block text-xs font-medium text-foreground mb-1">
                    亏损暂停阈值 (bps)
                  </label>
                  <Input
                    id="follow-loss-limit"
                    value={lossLimitBps}
                    onChange={(e) => {
                      setLossLimitBps(e.target.value)
                      invalidatePreview()
                    }}
                    inputMode="numeric"
                    className="font-mono"
                  />
                </div>
              </div>

              <div className="rounded-md border border-[#E4E2DD] dark:border-border bg-[#F7F6F3] dark:bg-secondary/30 p-3 text-xs space-y-1 text-[#4B4740] dark:text-muted-foreground">
                <div className="flex items-center gap-1.5 font-medium text-foreground">
                  <Info className="h-3.5 w-3.5" />
                  <span>入场与退出规则（不可暗改）</span>
                </div>
                <p>• 入场模式：<strong className="font-mono">next_signal</strong>（仅跟随启用后的首个新信号，不自动追单历史仓位）。</p>
                <p>• 仅限 BTC/USDT 模拟现货，无借贷、无做空；亏损达到阈值仅暂停新开仓，不保证止损价。</p>
                <p>• 不触碰真实钱包余额，不触发任何链上资产签名。</p>
              </div>

              {mockEnabled && (
                <label className="flex items-center gap-2 text-[11px] font-mono text-[#6F6B64] pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid="mock-expired-preview-toggle"
                    checked={simulateExpired}
                    onChange={(e) => {
                      setSimulateExpired(e.target.checked)
                      invalidatePreview()
                    }}
                  />
                  <span>[DEV 测试] 模拟已过期的费用预览（验证 409 PREVIEW_EXPIRED）</span>
                </label>
              )}

              {previewError && (
                <div
                  role="alert"
                  data-testid="preview-error-alert"
                  className="rounded-md border border-red-300 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-800 dark:text-red-300"
                >
                  {previewError}
                </div>
              )}

              <Button
                type="submit"
                disabled={previewLoading}
                data-testid="btn-preview-follow"
                className="w-full bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-primary dark:text-primary-foreground"
              >
                {previewLoading ? "正在计算费用预览…" : "第一步：预览预算与费用"}
              </Button>
            </form>

            {/* Step 2: Preview Summary & Explicit Terms Confirmation */}
            {preview && (
              <div
                data-testid="follow-preview-panel"
                className="pt-4 border-t border-[#E4E2DD] dark:border-border space-y-3"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-foreground">第二步：费用与风险确认</span>
                  <span className="font-mono text-[11px] text-[#6F6B64]">
                    有效期至 {formatUtcTimestamp(preview.expiresAt)}
                  </span>
                </div>

                <div className="rounded-md bg-[#F7F6F3] dark:bg-secondary/50 p-3 space-y-1.5 text-xs font-mono">
                  <div className="flex justify-between">
                    <span className="text-[#6F6B64] font-sans">隔离预算</span>
                    <span>{preview.config.budget} USDT</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6F6B64] font-sans">单笔上限 / 持仓上限</span>
                    <span>{preview.config.maxOrder} / {preview.config.maxPosition}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6F6B64] font-sans">服务端锁定费率（客户端不可修改）</span>
                    <span>{preview.feeBps} bps ({(preview.feeBps / 100).toFixed(2)}%)</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6F6B64] font-sans">单笔最高预估模拟费用</span>
                    <span>{preview.estimatedMaxOrderFee} USDT</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6F6B64] font-sans">条款版本</span>
                    <span>{preview.termsVersion}</span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 pt-1">
                  <Checkbox
                    id="accept-terms"
                    data-testid="checkbox-accept-terms"
                    checked={termsAccepted}
                    onCheckedChange={(checked) => setTermsAccepted(checked === true)}
                  />
                  <label htmlFor="accept-terms" className="text-xs text-[#4B4740] dark:text-muted-foreground leading-relaxed cursor-pointer">
                    我已阅读该策略的最差回撤与亏损情景，确认在模拟账户中按双边 {preview.feeBps} bps 费率试运行，并知悉不触碰真实资金。
                  </label>
                </div>

                {confirmError && (
                  <div
                    role="alert"
                    data-testid="confirm-error-alert"
                    className="rounded-md border border-red-300 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-800 dark:text-red-300"
                  >
                    {confirmError}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleDeclinePreview}
                    data-testid="btn-decline-follow"
                  >
                    拒绝 / 取消
                  </Button>
                  <Button
                    type="button"
                    onClick={() => void handleConfirmFollow()}
                    disabled={confirmLoading}
                    data-testid="btn-confirm-follow"
                    className="bg-[#1F7A4D] text-white hover:bg-[#18603C]"
                  >
                    {confirmLoading ? "创建中…" : "确认启用模拟跟随"}
                  </Button>
                </div>
              </div>
            )}

            {createdFollowId && (
              <div className="rounded-md border border-emerald-300 bg-emerald-50 p-3 text-xs text-[#1F7A4D]">
                模拟跟随已创建，正在跳转详情页…
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}
