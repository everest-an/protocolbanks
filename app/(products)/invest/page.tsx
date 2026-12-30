"use client"

import { useEffect, useState, useCallback } from "react"
import Link from "next/link"
import {
  ArrowRight,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  ShieldCheck,
  AlertTriangle,
  Clock,
  RefreshCw,
  Compass,
  Briefcase,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { tradefiClient } from "@/lib/tradefi/client"
import type { FollowDetail, Portfolio, Strategy } from "@/lib/tradefi/types"
import {
  formatBps,
  formatBtc,
  formatDays,
  formatUsdt,
  formatUtcTimestamp,
  pnlDirection,
  riskLabel,
  sourceLabel,
} from "@/lib/tradefi/format"
import { TronReadonlyCard } from "@/components/tradefi/tron-readonly-card"

function PnlBadge({ value, unit = "USDT" }: { value: string | null; unit?: string }) {
  const dir = pnlDirection(value)
  if (dir === "missing") {
    return <span className="font-mono text-muted-foreground">--</span>
  }
  const Icon = dir === "up" ? ArrowUpRight : dir === "down" ? ArrowDownRight : Minus
  const colorClass =
    dir === "up"
      ? "text-[#1F7A4D] dark:text-emerald-400"
      : dir === "down"
        ? "text-red-700 dark:text-red-400"
        : "text-[#6F6B64] dark:text-muted-foreground"

  return (
    <span className={`inline-flex items-center gap-0.5 font-mono tabular-nums font-medium ${colorClass}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{formatUsdt(value, { signed: true, decimals: 2, showUnit: false })}</span>
      {unit ? <span className="text-xs ml-0.5">{unit}</span> : null}
    </span>
  )
}

function followStatusBadge(status: FollowDetail["status"]) {
  switch (status) {
    case "active":
      return {
        label: "运行中",
        cls: "bg-emerald-50 text-[#1F7A4D] border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900",
      }
    case "paused":
      return {
        label: "已暂停（保留持仓）",
        cls: "bg-amber-50 text-[#8A6116] border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900",
      }
    case "stopping":
      return {
        label: "停止中 · 撤单/残余仓位",
        cls: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900",
      }
    case "stopped":
      return {
        label: "已停止",
        cls: "bg-neutral-100 text-[#6F6B64] border-neutral-200 dark:bg-secondary dark:text-muted-foreground dark:border-border",
      }
  }
}

export default function InvestHomePage() {
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null)
  const [asOf, setAsOf] = useState<string | null>(null)
  const [follows, setFollows] = useState<FollowDetail[]>([])
  const [strategies, setStrategies] = useState<Strategy[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadAll = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [pRes, fRes, sRes] = await Promise.all([
        tradefiClient.getPortfolio(),
        tradefiClient.listFollows(),
        tradefiClient.listStrategies({ sort: "drawdown", window: "30d" }),
      ])
      setPortfolio(pRes.data)
      setAsOf(pRes.asOf)
      setFollows(fRes.data.items)
      setStrategies(sRes.data.items.slice(0, 3))
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载模拟资产数据失败，请重试。")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  return (
    <div className="space-y-6">
      {/* Page Title & Quick Context */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6F6B64] dark:text-muted-foreground">
            [ tradefi · paper wealth overview ]
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            模拟资产总览
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => void loadAll()} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            刷新估值
          </Button>
          <Button asChild size="sm" className="bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-primary dark:text-primary-foreground">
            <Link href="/invest/discover">
              <Compass className="h-3.5 w-3.5 mr-1.5" />
              逛策略广场
            </Link>
          </Button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-sm text-red-800 dark:text-red-300">
            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={() => void loadAll()}>
            重试
          </Button>
        </div>
      )}

      {/* Alipay-Wealth Inspired Asset Hero Card */}
      <section
        data-testid="paper-asset-hero"
        className="rounded-xl border border-[#E4E2DD] dark:border-border bg-white dark:bg-card overflow-hidden"
      >
        <div className="p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-[#6F6B64] dark:text-muted-foreground">
                模拟总资产（Paper Equity）
              </span>
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-[#8A6116] dark:bg-amber-950/60 dark:text-amber-300">
                仅模拟账户 · 不含链上钱包
              </span>
            </div>
            <span className="font-mono text-[11px] text-[#6F6B64] dark:text-muted-foreground flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {formatUtcTimestamp(asOf)}
            </span>
          </div>

          {loading || !portfolio ? (
            <div className="mt-4 space-y-3">
              <div className="h-10 w-56 rounded bg-neutral-100 dark:bg-secondary animate-pulse" />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-12 rounded bg-neutral-100 dark:bg-secondary animate-pulse" />
                ))}
              </div>
            </div>
          ) : (
            <>
              <div className="mt-3 flex flex-col sm:flex-row sm:items-baseline justify-between gap-4">
                <div>
                  <div
                    data-testid="paper-equity-value"
                    className="font-mono text-3xl sm:text-4xl font-bold tabular-nums tracking-tight text-foreground"
                  >
                    {formatUsdt(portfolio.equity, { decimals: 2, showUnit: false })}
                    <span className="ml-1.5 text-base font-normal text-[#6F6B64] dark:text-muted-foreground">
                      {portfolio.currency}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#6F6B64] dark:text-muted-foreground">
                    精确账本估值：<span className="font-mono tabular-nums">{portfolio.equity} USDT</span>（匿名访客无需签名即可体验）
                  </p>
                </div>

                {/* Primary Mobile/Desktop Action */}
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    asChild
                    className="bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-primary dark:text-primary-foreground w-full sm:w-auto"
                  >
                    <Link href="/invest/discover">
                      开始模拟跟随
                      <ArrowRight className="ml-1.5 h-4 w-4" />
                    </Link>
                  </Button>
                  <Button asChild variant="outline" className="w-full sm:w-auto">
                    <Link href="/invest/portfolio">
                      <Briefcase className="mr-1.5 h-4 w-4" />
                      持仓与流水
                    </Link>
                  </Button>
                </div>
              </div>

              {/* 4-column Asset Breakdown */}
              <div className="mt-6 pt-5 border-t border-[#E4E2DD] dark:border-border grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <div className="text-xs text-[#6F6B64] dark:text-muted-foreground">昨日/当日净变化</div>
                  <div className="mt-1 text-base" data-testid="paper-day-pnl">
                    <PnlBadge value={portfolio.dayPnl} />
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#6F6B64] dark:text-muted-foreground">累计净盈亏（扣费后）</div>
                  <div className="mt-1 text-base" data-testid="paper-net-pnl">
                    <PnlBadge value={portfolio.netPnl} />
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#6F6B64] dark:text-muted-foreground">可用模拟预算</div>
                  <div className="mt-1 font-mono text-base font-medium tabular-nums text-foreground">
                    {formatUsdt(portfolio.availableCash, { decimals: 2 })}
                  </div>
                  <div className="text-[11px] font-mono text-[#6F6B64] dark:text-muted-foreground">
                    已隔离占用 {formatUsdt(portfolio.reservedCash, { decimals: 2 })}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#6F6B64] dark:text-muted-foreground">累计模拟费用 (2 bps)</div>
                  <div className="mt-1 font-mono text-base font-medium tabular-nums text-foreground">
                    {portfolio.fees} USDT
                  </div>
                  <div className="text-[11px] text-[#6F6B64] dark:text-muted-foreground">
                    当前现货持仓：{portfolio.positions.length} 笔
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Risk & Rule Disclosure Footer */}
        <div className="border-t border-[#E4E2DD] dark:border-border bg-[#F7F6F3] dark:bg-secondary/40 px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6F6B64] dark:text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-[#1F7A4D] dark:text-emerald-400 shrink-0" />
            <span>每个跟随预算原子隔离；暂停仅撤未成交开仓单，不等于已平仓；亏损不保证止损价。</span>
          </div>
          <Link href="/invest/statements" className="font-medium text-foreground hover:underline shrink-0">
            查看作者/渠道分账账单 →
          </Link>
        </div>
      </section>

      {/* Active Follows & Positions */}
      <section className="space-y-3" aria-labelledby="active-follows-heading">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 id="active-follows-heading" className="text-lg font-bold text-foreground">
              我的模拟跟随与风险状态
            </h2>
            <p className="text-xs text-[#6F6B64] dark:text-muted-foreground">
              独立预算隔离执行，实时核对作者信号与个人成交偏差
            </p>
          </div>
          <Link href="/invest/portfolio" className="text-xs font-medium text-primary hover:underline shrink-0">
            全部明细 →
          </Link>
        </div>

        {loading ? (
          <div className="grid gap-3 grid-cols-1 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-36 rounded-lg border border-[#E4E2DD] bg-white animate-pulse" />
            ))}
          </div>
        ) : follows.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#E4E2DD] dark:border-border bg-white dark:bg-card p-8 text-center">
            <p className="text-sm font-medium text-foreground">尚未创建模拟跟随</p>
            <p className="mt-1 text-xs text-[#6F6B64] dark:text-muted-foreground">
              先从低回撤策略开始，输入模拟预算体验首个新信号执行。
            </p>
            <Button asChild size="sm" className="mt-4">
              <Link href="/invest/discover">前往发现广场</Link>
            </Button>
          </div>
        ) : (
          <div className="grid gap-3 grid-cols-1 lg:grid-cols-3">
            {follows.map((flw) => {
              const badge = followStatusBadge(flw.status)
              const hasResidual = Number(flw.residualQty) > 0
              return (
                <Link
                  key={flw.id}
                  href={`/invest/follows/${flw.id}`}
                  data-testid={`follow-card-${flw.id}`}
                  className="group rounded-lg border border-[#E4E2DD] dark:border-border bg-white dark:bg-card p-4 transition-colors hover:border-neutral-400 dark:hover:border-primary/50 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-medium text-foreground group-hover:text-primary transition-colors truncate">
                          {flw.strategyName || flw.config.revisionId}
                        </h3>
                        <p className="font-mono text-[11px] text-[#6F6B64] dark:text-muted-foreground">
                          {flw.config.symbol} · {flw.config.revisionId}
                        </p>
                      </div>
                      <span className={`text-[11px] font-medium px-2 py-0.5 rounded border shrink-0 ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 pt-3 border-t border-[#E4E2DD] dark:border-border">
                      <div>
                        <div className="text-[11px] text-[#6F6B64] dark:text-muted-foreground">净盈亏</div>
                        <div className="mt-0.5 text-sm">
                          <PnlBadge value={flw.netPnl} unit="" />
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[#6F6B64] dark:text-muted-foreground">隔离预算</div>
                        <div className="mt-0.5 font-mono text-sm tabular-nums text-foreground">
                          {formatUsdt(flw.config.budget, { decimals: 2, showUnit: false })}
                        </div>
                      </div>
                    </div>

                    {hasResidual && (
                      <div className="mt-2.5 rounded bg-red-50 dark:bg-red-950/40 px-2.5 py-1.5 text-[11px] text-red-700 dark:text-red-300 font-mono">
                        残余未平仓：{formatBtc(flw.residualQty)}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-xs text-[#6F6B64] dark:text-muted-foreground">
                    <span>管理暂停 / 退出与成交对比</span>
                    <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </section>

      {/* Low-Drawdown Curated Strategies */}
      <section className="space-y-3" aria-labelledby="curated-strategies-heading">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 id="curated-strategies-heading" className="text-lg font-bold text-foreground">
              低回撤优先 · 精选策略入口
            </h2>
            <p className="text-xs text-[#6F6B64] dark:text-muted-foreground">
              默认按历史最大回撤升序排序，不按单一收益率盲目排榜
            </p>
          </div>
          <Link href="/invest/discover" className="text-xs font-medium text-primary hover:underline shrink-0">
            筛选全部策略 →
          </Link>
        </div>

        <div className="grid gap-3 grid-cols-1 lg:grid-cols-3">
          {strategies.map((s) => {
            const risk = riskLabel(s.risk)
            const retDir = pnlDirection(s.netReturnBps)
            return (
              <Link
                key={s.id}
                href={`/invest/strategies/${s.id}`}
                className="group rounded-lg border border-[#E4E2DD] dark:border-border bg-white dark:bg-card p-4 hover:border-neutral-400 dark:hover:border-primary/50 transition-colors flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                    <span className="px-1.5 py-0.5 rounded bg-[#F7F6F3] dark:bg-secondary text-[#6F6B64] dark:text-muted-foreground">
                      {sourceLabel(s.source)}
                    </span>
                    <span
                      className={
                        risk.tone === "ok"
                          ? "text-[#1F7A4D] dark:text-emerald-400"
                          : risk.tone === "warn"
                            ? "text-[#8A6116] dark:text-amber-400"
                            : risk.tone === "danger"
                              ? "text-red-700 dark:text-red-400"
                              : "text-[#6F6B64] dark:text-muted-foreground"
                      }
                    >
                      {risk.label}
                    </span>
                  </div>
                  <h3 className="mt-2 text-sm font-medium text-foreground group-hover:text-primary transition-colors">
                    {s.name}
                  </h3>
                  <p className="mt-1 text-xs text-[#6F6B64] dark:text-muted-foreground line-clamp-2">
                    {s.riskSummary || "暂无风险摘要数据"}
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#E4E2DD] dark:border-border text-xs">
                  <div>
                    <div className="text-[11px] text-[#6F6B64] dark:text-muted-foreground">最大回撤</div>
                    <div className="mt-0.5 font-mono font-medium tabular-nums text-[#8A6116] dark:text-amber-400">
                      {s.maxDrawdownBps !== null && s.maxDrawdownBps !== undefined ? `-${formatBps(s.maxDrawdownBps)}` : "--"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#6F6B64] dark:text-muted-foreground">30日净收益</div>
                    <div
                      className={`mt-0.5 font-mono font-medium tabular-nums ${
                        retDir === "up"
                          ? "text-[#1F7A4D] dark:text-emerald-400"
                          : retDir === "down"
                            ? "text-red-700 dark:text-red-400"
                            : "text-muted-foreground"
                      }`}
                    >
                      {formatBps(s.netReturnBps, { signed: true })}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#6F6B64] dark:text-muted-foreground">运行时长</div>
                    <div className="mt-0.5 font-mono tabular-nums text-foreground">{formatDays(s.days)}</div>
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      </section>

      {/* Independent Read-only TRON Wallet Zone */}
      <TronReadonlyCard />
    </div>
  )
}
