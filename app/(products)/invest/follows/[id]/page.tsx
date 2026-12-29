"use client"

import { useEffect, useState, useCallback } from "react"
import { useParams } from "next/navigation"
import Link from "next/link"
import {
  ArrowLeft,
  Pause,
  Play,
  Square,
  AlertTriangle,
  RefreshCw,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  ShieldAlert,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { tradefiClient } from "@/lib/tradefi/client"
import { trackTradefiEvent } from "@/lib/tradefi/telemetry"
import type {
  FollowDetail,
  FollowExitMode,
  TradeFill,
  TradeOrder,
} from "@/lib/tradefi/types"
import {
  formatBps,
  formatBtc,
  formatUsdt,
  formatUtcTimestamp,
  pnlDirection,
  asArray,
} from "@/lib/tradefi/format"

function statusMeta(status: FollowDetail["status"]) {
  switch (status) {
    case "active":
      return {
        label: "运行中 (active)",
        cls: "bg-emerald-50 text-[#1F7A4D] border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300",
      }
    case "paused":
      return {
        label: "已暂停 · 保留现有持仓 (paused)",
        cls: "bg-amber-50 text-[#8A6116] border-amber-200 dark:bg-amber-950/40 dark:text-amber-300",
      }
    case "stopping":
      return {
        label: "停止中 · 撤单/平仓未结 (stopping)",
        cls: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300",
      }
    case "stopped":
      return {
        label: "已停止 (stopped)",
        cls: "bg-neutral-100 text-[#6F6B64] border-neutral-200 dark:bg-secondary dark:text-muted-foreground",
      }
  }
}

export default function FollowDetailPage() {
  const params = useParams<{ id: string }>()
  const followId = params?.id || ""

  const [follow, setFollow] = useState<FollowDetail | null>(null)
  const [orders, setOrders] = useState<TradeOrder[]>([])
  const [fills, setFills] = useState<TradeFill[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionBusy, setActionBusy] = useState(false)
  const [actionNotice, setActionNotice] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [showStopPanel, setShowStopPanel] = useState(false)
  const [exitMode, setExitMode] = useState<FollowExitMode>("keep")

  const loadFollow = useCallback(async () => {
    if (!followId) return
    setLoading(true)
    setError(null)
    try {
      const [fRes, oRes, fiRes] = await Promise.all([
        tradefiClient.getFollow(followId),
        tradefiClient.listOrders(followId),
        tradefiClient.listFills(followId),
      ])
      setFollow(fRes.data)
      setOrders(asArray(oRes.data.items))
      setFills(asArray(fiRes.data.items))
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载跟随详情失败。")
    } finally {
      setLoading(false)
    }
  }, [followId])

  useEffect(() => {
    void loadFollow()
  }, [loadFollow])

  const executeAction = async (action: "pause" | "resume" | "stop", exit?: FollowExitMode) => {
    if (!follow) return
    setActionBusy(true)
    setActionNotice(null)
    setActionError(null)
    try {
      const { envelope, status } = await tradefiClient.actionFollow(follow.id, {
        expectedVersion: follow.version,
        action,
        exit,
      })
      setFollow(envelope.data)
      setShowStopPanel(false)
      if (action === "pause" || action === "stop") {
        trackTradefiEvent({
          type: action,
          strategyVersion: follow.config.revisionId,
        })
      }
      if (status === 202) {
        setActionNotice(
          "已受理停止请求（HTTP 202）：存在未决挂单或残余仓位，当前保持「停止中 (stopping)」，撤单和平仓核实前不会显示为已平仓。",
        )
      } else if (action === "pause") {
        setActionNotice("已暂停接收新信号，已撤未成交开仓单；现有持仓保持不变（暂停不等于已平仓）。")
      } else if (action === "resume") {
        setActionNotice("已恢复跟随：仅对恢复后的新信号生效。")
      } else {
        setActionNotice("已完成停止跟随。")
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "操作失败，请刷新后重试。")
    } finally {
      setActionBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-44 rounded bg-neutral-200 dark:bg-secondary animate-pulse" />
        <div className="h-56 rounded-xl border border-[#E4E2DD] bg-white dark:bg-card animate-pulse" />
      </div>
    )
  }

  if (error || !follow) {
    return (
      <div className="rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/30 p-6 space-y-3">
        <p className="text-sm text-red-800 dark:text-red-300">{error || "未找到该跟随记录。"}</p>
        <Button asChild size="sm" variant="outline">
          <Link href="/invest">返回资产总览</Link>
        </Button>
      </div>
    )
  }

  const meta = statusMeta(follow.status)
  const netDir = pnlDirection(follow.netPnl)
  const hasResidual = Number(follow.residualQty) > 0
  const hasOpenOrders = asArray(follow.openOrders).length > 0

  return (
    <div className="space-y-6">
      {/* Top bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/invest" className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6F6B64] hover:text-foreground">
          <ArrowLeft className="h-3.5 w-3.5" />
          返回资产总览
        </Link>
        <Button type="button" variant="outline" size="sm" onClick={() => void loadFollow()}>
          <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
          刷新状态
        </Button>
      </div>

      {/* Follow Summary & Control Header */}
      <section className="rounded-xl border border-[#E4E2DD] dark:border-border bg-white dark:bg-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-[#6F6B64]">{follow.id}</span>
              <span
                data-testid="follow-status-badge"
                className={`text-xs font-medium px-2.5 py-0.5 rounded border ${meta.cls}`}
              >
                {meta.label}
              </span>
              <span className="font-mono text-[11px] text-[#6F6B64]">v{follow.version}</span>
            </div>
            <h1 className="mt-1.5 text-xl sm:text-2xl font-bold text-foreground">
              {follow.strategyName || follow.config.revisionId}
            </h1>
            <p className="mt-1 font-mono text-xs text-[#6F6B64]">
              {follow.config.symbol} · 版本 {follow.config.revisionId} · 创建于 {formatUtcTimestamp(follow.createdAt)}
            </p>
          </div>

          {/* Pause / Resume / Stop Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {follow.status === "active" && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={actionBusy}
                data-testid="btn-follow-pause"
                onClick={() => void executeAction("pause")}
              >
                <Pause className="h-3.5 w-3.5 mr-1.5" />
                暂停跟随
              </Button>
            )}
            {follow.status === "paused" && (
              <Button
                type="button"
                size="sm"
                disabled={actionBusy}
                data-testid="btn-follow-resume"
                onClick={() => void executeAction("resume")}
                className="bg-[#1F7A4D] text-white hover:bg-[#18603C]"
              >
                <Play className="h-3.5 w-3.5 mr-1.5" />
                恢复跟随
              </Button>
            )}
            {follow.status !== "stopped" && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={actionBusy}
                data-testid="btn-follow-stop-open"
                onClick={() => setShowStopPanel((v) => !v)}
                className="border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400"
              >
                <Square className="h-3.5 w-3.5 mr-1.5" />
                停止跟随 / 退出
              </Button>
            )}
          </div>
        </div>

        {/* Stopping / Residual Position Prominent Warning (MUST survive reload!) */}
        {(follow.status === "stopping" || hasResidual || hasOpenOrders) && (
          <div
            data-testid="stopping-residual-banner"
            className="rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-3.5 text-xs text-red-800 dark:text-red-300 space-y-1"
          >
            <div className="flex items-center gap-1.5 font-bold">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>撤单与残余仓位核实提醒（未平仓前不显示为已平仓）</span>
            </div>
            <p>
              当前未决挂单：<strong className="font-mono">{asArray(follow.openOrders).length}</strong> 笔 · 残余仓位：
              <strong className="font-mono" data-testid="residual-qty-value">{formatBtc(follow.residualQty)}</strong>
            </p>
            {follow.skipReason && <p>{follow.skipReason}</p>}
          </div>
        )}

        {actionNotice && (
          <div
            data-testid="follow-action-notice"
            className="rounded-md border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-[#8A6116] dark:text-amber-300"
          >
            {actionNotice}
          </div>
        )}

        {actionError && (
          <div
            role="alert"
            data-testid="follow-action-error"
            className="rounded-md border border-red-300 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-800 dark:text-red-300"
          >
            {actionError}
          </div>
        )}

        {/* Explicit Stop / Exit Mode Confirmation Panel */}
        {showStopPanel && follow.status !== "stopped" && (
          <div
            data-testid="stop-exit-panel"
            className="rounded-lg border border-red-200 dark:border-red-900 bg-[#F7F6F3] dark:bg-secondary/40 p-4 space-y-3"
          >
            <h2 className="text-sm font-bold text-foreground">选择停止跟随后的持仓处理方式（已停止后不可恢复）</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="rounded-md border border-[#E4E2DD] dark:border-border bg-white dark:bg-card p-3 cursor-pointer flex items-start gap-2">
                <input
                  type="radio"
                  name="exitMode"
                  value="keep"
                  data-testid="radio-exit-keep"
                  checked={exitMode === "keep"}
                  onChange={() => setExitMode("keep")}
                />
                <div>
                  <div className="font-medium text-foreground">保留仓位 (exit = keep)</div>
                  <p className="mt-0.5 text-[#6F6B64]">撤消未成交挂单，将剩余现货归入个人模拟持仓自行管理。</p>
                </div>
              </label>
              <label className="rounded-md border border-[#E4E2DD] dark:border-border bg-white dark:bg-card p-3 cursor-pointer flex items-start gap-2">
                <input
                  type="radio"
                  name="exitMode"
                  value="close"
                  data-testid="radio-exit-close"
                  checked={exitMode === "close"}
                  onChange={() => setExitMode("close")}
                />
                <div>
                  <div className="font-medium text-foreground">等待实际平仓 (exit = close)</div>
                  <p className="mt-0.5 text-[#6F6B64]">先禁新开仓并撤单，按市价/模拟成交平掉持仓；未决期间保持 stopping。</p>
                </div>
              </label>
            </div>
            <div className="flex items-center justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowStopPanel(false)}>
                取消
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={actionBusy}
                data-testid="btn-confirm-stop"
                onClick={() => void executeAction("stop", exitMode)}
                className="bg-red-700 text-white hover:bg-red-800"
              >
                确认停止跟随
              </Button>
            </div>
          </div>
        )}

        {/* Metrics Comparison: Author vs Follower */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 pt-4 border-t border-[#E4E2DD] dark:border-border">
          <div>
            <div className="text-[11px] text-[#6F6B64]">隔离预算</div>
            <div className="mt-1 font-mono text-base font-medium tabular-nums">
              {follow.config.budget} USDT
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#6F6B64]">个人净盈亏 (扣费后)</div>
            <div
              data-testid="follow-net-pnl"
              className={`mt-1 inline-flex items-center gap-0.5 font-mono text-base font-bold tabular-nums ${
                netDir === "up"
                  ? "text-[#1F7A4D] dark:text-emerald-400"
                  : netDir === "down"
                    ? "text-red-700 dark:text-red-400"
                    : "text-foreground"
              }`}
            >
              {netDir === "up" && <ArrowUpRight className="h-4 w-4" aria-hidden="true" />}
              {netDir === "down" && <ArrowDownRight className="h-4 w-4" aria-hidden="true" />}
              <span>{formatUsdt(follow.netPnl, { signed: true, decimals: 6 })}</span>
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#6F6B64]">累计模拟费用</div>
            <div className="mt-1 font-mono text-base tabular-nums text-foreground" data-testid="follow-fees">
              {follow.fees} USDT
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#6F6B64]">作者 vs 个人收益率</div>
            <div className="mt-1 font-mono text-sm tabular-nums text-foreground">
              <span>作者 {formatBps(follow.authorReturnBps, { signed: true })}</span>
              <span className="mx-1 text-[#6F6B64]">/</span>
              <span>个人 {formatBps(follow.followerReturnBps, { signed: true })}</span>
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#6F6B64]">当前持仓数量</div>
            <div className="mt-1 font-mono text-base tabular-nums text-foreground">
              {formatBtc(follow.positionQty)}
            </div>
          </div>
        </div>

        {follow.skipReason && follow.status !== "stopping" && (
          <div className="rounded-md bg-[#F7F6F3] dark:bg-secondary/40 px-3 py-2 text-xs text-[#4B4740] dark:text-muted-foreground flex items-center gap-2">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span>状态说明：{follow.skipReason}</span>
          </div>
        )}
      </section>

      {/* Orders & Fills Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Orders */}
        <section className="rounded-xl border border-[#E4E2DD] dark:border-border bg-white dark:bg-card p-5 space-y-3 min-w-0">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-foreground">委托订单记录（含挂单与拒单）</h2>
            <span className="font-mono text-xs text-[#6F6B64]">{orders.length} 笔</span>
          </div>
          {orders.length === 0 ? (
            <p className="text-xs text-[#6F6B64] py-6 text-center">尚无信号触发委托，等待策略发出首个新信号。</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-[#E4E2DD] dark:border-border text-[#6F6B64] font-mono">
                    <th className="py-2 pr-2">信号/方向</th>
                    <th className="py-2 px-2">委托量</th>
                    <th className="py-2 px-2">已成交</th>
                    <th className="py-2 pl-2 text-right">状态</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E2DD] dark:divide-border font-mono tabular-nums">
                  {orders.map((o) => (
                    <tr key={o.id}>
                      <td className="py-2.5 pr-2">
                        <div className="text-foreground">{o.side.toUpperCase()}</div>
                        <div className="text-[10px] text-[#6F6B64]">{o.signalId}</div>
                      </td>
                      <td className="py-2.5 px-2">{o.qty}</td>
                      <td className="py-2.5 px-2">{o.filledQty}</td>
                      <td className="py-2.5 pl-2 text-right">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[11px] ${
                            o.status === "filled"
                              ? "bg-emerald-50 text-[#1F7A4D]"
                              : o.status === "rejected"
                                ? "bg-red-50 text-red-700"
                                : "bg-amber-50 text-[#8A6116]"
                          }`}
                        >
                          {o.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Fills */}
        <section className="rounded-xl border border-[#E4E2DD] dark:border-border bg-white dark:bg-card p-5 space-y-3 min-w-0">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-foreground">实际成交与费用明细</h2>
            <span className="font-mono text-xs text-[#6F6B64]">{fills.length} 笔</span>
          </div>
          {fills.length === 0 ? (
            <p className="text-xs text-[#6F6B64] py-6 text-center">尚无成交记录（拒单不收取任何费用）。</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-[#E4E2DD] dark:border-border text-[#6F6B64] font-mono">
                    <th className="py-2 pr-2">成交量 (BTC)</th>
                    <th className="py-2 px-2">成交价</th>
                    <th className="py-2 px-2">平台费</th>
                    <th className="py-2 pl-2 text-right">时间 (UTC)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E2DD] dark:divide-border font-mono tabular-nums">
                  {fills.map((f) => (
                    <tr key={f.id}>
                      <td className="py-2.5 pr-2 text-foreground">{f.qty}</td>
                      <td className="py-2.5 px-2">{f.price}</td>
                      <td className="py-2.5 px-2 text-[#8A6116]">{f.serviceFee}</td>
                      <td className="py-2.5 pl-2 text-right text-[11px] text-[#6F6B64]">
                        {formatUtcTimestamp(f.at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
