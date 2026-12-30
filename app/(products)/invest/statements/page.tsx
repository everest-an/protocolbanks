"use client"

import { useEffect, useState, useCallback } from "react"
import {
  AlertTriangle,
  ShieldCheck,
  RefreshCw,
  FileWarning,
  CheckCircle2,
  Lock,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { tradefiClient } from "@/lib/tradefi/client"
import type { ClaimPreview, Statement, TronWalletReadonly } from "@/lib/tradefi/types"
import { asArray, formatBps } from "@/lib/tradefi/format"
import { TronReadonlyCard } from "@/components/tradefi/tron-readonly-card"

function statementStatusBadge(status: Statement["status"]) {
  switch (status) {
    case "pending":
      return { label: "未到账/待确认 (pending)", cls: "bg-neutral-100 text-[#6F6B64] border-neutral-200" }
    case "review":
      return { label: "7日异议复核期 (review)", cls: "bg-amber-50 text-[#8A6116] border-amber-200" }
    case "payable":
      return { label: "待注资应付 (payable)", cls: "bg-blue-50 text-blue-700 border-blue-200" }
    case "funded":
      return { label: "已注资 · 可测试领取 (funded)", cls: "bg-emerald-50 text-[#1F7A4D] border-emerald-200" }
    case "confirmed":
      return { label: "链上已核销 (confirmed)", cls: "bg-emerald-100 text-[#1F7A4D] border-emerald-300" }
    case "disputed":
      return { label: "争议冻结中 (disputed)", cls: "bg-red-50 text-red-700 border-red-200" }
  }
}

export default function InvestStatementsPage() {
  const [period, setPeriod] = useState("all")
  const [statements, setStatements] = useState<Statement[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Wallet state mirrored from TronReadonlyCard for strict UI gating
  const [tronWallet, setTronWallet] = useState<TronWalletReadonly | null>(null)
  const [tronError, setTronError] = useState<string | null>(null)

  // Claim preview & dispute state
  const [claimPreview, setClaimPreview] = useState<ClaimPreview | null>(null)
  const [claimError, setClaimError] = useState<string | null>(null)
  const [claimStatementId, setClaimStatementId] = useState<string | null>(null)
  const [disputeTarget, setDisputeTarget] = useState<Statement | null>(null)
  const [disputeReason, setDisputeReason] = useState("")
  const [disputeMsg, setDisputeMsg] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const loadStatements = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await tradefiClient.listStatements(period)
      setStatements(asArray(res.data.items))
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载分账账单失败。")
    } finally {
      setLoading(false)
    }
  }, [period])

  useEffect(() => {
    void loadStatements()
  }, [loadStatements])

  const handleWalletLoaded = useCallback((wallet: TronWalletReadonly | null, errCode: string | null) => {
    setTronWallet(wallet)
    setTronError(errCode)
    // Clear any stale claim preview when wallet state/chain/address changes!
    setClaimPreview(null)
    setClaimError(null)
  }, [])

  const handleClaimPreview = async (stmt: Statement) => {
    setBusyId(stmt.id)
    setClaimStatementId(stmt.id)
    setClaimPreview(null)
    setClaimError(null)
    try {
      const res = await tradefiClient.claimPreview(stmt.id, {
        expectedVersion: stmt.version,
      })
      setClaimPreview(res.data)
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : "无法生成测试领取预览。")
    } finally {
      setBusyId(null)
    }
  }

  const handleSubmitDispute = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!disputeTarget) return
    setBusyId(disputeTarget.id)
    setDisputeMsg(null)
    setClaimError(null)
    try {
      await tradefiClient.disputeStatement(disputeTarget.id, {
        expectedVersion: disputeTarget.version,
        reason: disputeReason,
      })
      setDisputeMsg(`已对账单 ${disputeTarget.id} 提交异议，状态已冻结为 disputed，复核前不可领取。`)
      setDisputeTarget(null)
      setDisputeReason("")
      await loadStatements()
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : "提交异议失败。")
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6F6B64]">
            [ tradefi · partner statements &amp; nile testnet claim ]
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            作者 / 渠道分账账单与测试领取
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#6F6B64]">
            仅展示本人归属口径，不公开任何用户地址或私人持仓；测试领取预览仅限 TRON Nile 测试网，绝不请求主网签名。
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="结算周期筛选"
            data-testid="statements-period-select"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="h-9 rounded-md border border-[#E4E2DD] dark:border-border bg-white dark:bg-card px-2.5 text-xs font-mono"
          >
            <option value="all">全部结算期</option>
            <option value="2026-12">2026-12</option>
            <option value="2026-11">2026-11</option>
            <option value="2026-10">2026-10</option>
            <option value="2026-09">2026-09</option>
          </select>
          <Button type="button" variant="outline" size="sm" onClick={() => void loadStatements()}>
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            刷新
          </Button>
        </div>
      </div>

      {/* Independent TRON Readonly Card (controls network & address validation) */}
      <TronReadonlyCard onWalletLoaded={handleWalletLoaded} />

      {/* Attribution Formula Reference */}
      <section className="rounded-lg border border-[#E4E2DD] dark:border-border bg-white dark:bg-card p-4 text-xs text-[#4B4740] dark:text-muted-foreground space-y-1">
        <div className="font-bold text-foreground">分账核算公式（SETTLEMENT.md 测试口径）</div>
        <p>
          • <strong>有渠道归属</strong>（实收 <span className="font-mono">0.042000 USDT / 42,000 units</span>）：作者 30% (<span className="font-mono">0.012600</span>) + 渠道 15% (<span className="font-mono">0.006300</span>) + 平台留存 55% (<span className="font-mono">0.023100</span>)。
        </p>
        <p>
          • <strong>无渠道归属</strong>（实收 <span className="font-mono">0.042000 USDT / 42,000 units</span>）：作者 30% (<span className="font-mono">0.012600</span>) + 平台留存 70% (<span className="font-mono">0.029400</span>)，无合格渠道时不虚构渠道支出。
        </p>
      </section>

      {error && (
        <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {disputeMsg && (
        <div
          data-testid="dispute-success-banner"
          className="rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3.5 text-xs text-[#8A6116] dark:text-amber-300"
        >
          {disputeMsg}
        </div>
      )}

      {claimError && (
        <div
          role="alert"
          data-testid="claim-error-banner"
          className="rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-3.5 text-xs text-red-800 dark:text-red-300 flex items-start gap-2"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{claimError}</span>
        </div>
      )}

      {/* Claim Preview Result Box (Read-only Preview — NEVER triggers mainnet signing) */}
      {claimPreview && (
        <section
          data-testid="claim-preview-panel"
          className="rounded-xl border-2 border-[#1F7A4D] bg-emerald-50/60 dark:bg-emerald-950/20 p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#1F7A4D] dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              <span>TRON Nile 测试领取预览（只读预览 · 需在测试钱包自行确认）</span>
            </div>
            <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/50 text-[#1F7A4D] dark:text-emerald-200">
              TESTNET ONLY
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs font-mono">
            <div>
              <div className="text-[#6F6B64] font-sans">网络</div>
              <div className="font-medium text-foreground">{claimPreview.network}</div>
            </div>
            <div>
              <div className="text-[#6F6B64] font-sans">测试合约</div>
              <div className="truncate text-foreground">{claimPreview.contract}</div>
            </div>
            <div>
              <div className="text-[#6F6B64] font-sans">代币</div>
              <div className="text-foreground">{claimPreview.token}</div>
            </div>
            <div>
              <div className="text-[#6F6B64] font-sans">批次号 (batchId)</div>
              <div className="text-foreground">{claimPreview.batchId}</div>
            </div>
            <div>
              <div className="text-[#6F6B64] font-sans">唯一权益号 (entitlementId)</div>
              <div className="text-foreground">{claimPreview.entitlementId}</div>
            </div>
            <div>
              <div className="text-[#6F6B64] font-sans">锁定收款地址 / 最小单位</div>
              <div className="text-foreground truncate">
                {claimPreview.recipient} · <strong>{claimPreview.amountUnits} units</strong>
              </div>
            </div>
          </div>
          <p className="text-[11px] text-[#4B4740] dark:text-muted-foreground">
            安全边界：本页面仅生成测试网领取预览，不发起任何主网交易签名，也不以点击预览作为付款成功依据；付款状态仅以链上固化回执核销为准。
          </p>
        </section>
      )}

      {/* Statements List */}
      <div className="space-y-4" data-testid="statements-list">
        {loading ? (
          <div className="h-48 rounded-xl border border-[#E4E2DD] bg-white animate-pulse" />
        ) : statements.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E4E2DD] bg-white p-8 text-center text-sm text-[#6F6B64]">
            该结算周期暂无账单记录。
          </div>
        ) : (
          statements.map((stmt) => {
            const badge = statementStatusBadge(stmt.status)
            const walletWrongChain = tronWallet !== null && tronWallet.network !== "tron-nile"
            const walletMismatch =
              tronWallet !== null &&
              Boolean(stmt.recipientAddress) &&
              tronWallet.address !== stmt.recipientAddress
            const statusAllowsClaim = stmt.status === "funded" && Boolean(stmt.batchId && stmt.entitlementId)

            return (
              <article
                key={stmt.id}
                data-testid={`statement-card-${stmt.id}`}
                className="rounded-xl border border-[#E4E2DD] dark:border-border bg-white dark:bg-card p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-foreground">{stmt.period}</span>
                      <span className="px-2 py-0.5 rounded bg-[#F7F6F3] dark:bg-secondary font-mono text-[11px]">
                        {stmt.role === "author" ? "作者分润 (author)" : "渠道分成 (channel)"}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-neutral-100 dark:bg-secondary text-[11px] text-[#4B4740] dark:text-muted-foreground">
                        {stmt.channelAttributed ? "有渠道归属" : "无渠道直客归属"}
                      </span>
                      <span className={`px-2 py-0.5 rounded border text-[11px] font-medium ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-[#6F6B64]">
                      账单 ID：{stmt.id} · v{stmt.version}
                      {stmt.batchId ? ` · 批次 ${stmt.batchId}` : " · 未入批次"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {(stmt.status === "review" || stmt.status === "payable") && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        data-testid={`dispute-open-btn-${stmt.id}`}
                        onClick={() => {
                          setDisputeTarget(stmt)
                          setDisputeReason("")
                        }}
                      >
                        <FileWarning className="h-3.5 w-3.5 mr-1.5" />
                        发起异议
                      </Button>
                    )}

                    <Button
                      type="button"
                      size="sm"
                      disabled={busyId === stmt.id}
                      data-testid={`claim-preview-btn-${stmt.id}`}
                      onClick={() => void handleClaimPreview(stmt)}
                      variant={statusAllowsClaim && !tronError && !walletWrongChain && !walletMismatch ? "default" : "outline"}
                      className={
                        statusAllowsClaim && !tronError && !walletWrongChain && !walletMismatch
                          ? "bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-primary"
                          : "text-[#6F6B64]"
                      }
                    >
                      {statusAllowsClaim && !tronError && !walletWrongChain && !walletMismatch ? (
                        <ShieldCheck className="h-3.5 w-3.5 mr-1.5" />
                      ) : (
                        <Lock className="h-3.5 w-3.5 mr-1.5" />
                      )}
                      {busyId === stmt.id && claimStatementId === stmt.id
                        ? "校验中…"
                        : "测试领取预览"}
                    </Button>
                  </div>
                </div>

                {/* Reconciliation Breakdown */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 rounded-lg bg-[#F7F6F3] dark:bg-secondary/40 p-3.5 text-xs font-mono tabular-nums">
                  <div>
                    <div className="text-[11px] font-sans text-[#6F6B64]">毛收入 (gross)</div>
                    <div className="mt-0.5 text-foreground">{stmt.gross}</div>
                  </div>
                  <div>
                    <div className="text-[11px] font-sans text-[#6F6B64]">成本/调整</div>
                    <div className="mt-0.5 text-foreground">{stmt.costs} / {stmt.adjustments}</div>
                  </div>
                  <div>
                    <div className="text-[11px] font-sans text-[#6F6B64]">合格基数 (eligible)</div>
                    <div className="mt-0.5 text-foreground">{stmt.eligible}</div>
                  </div>
                  <div>
                    <div className="text-[11px] font-sans text-[#6F6B64]">分成比例</div>
                    <div className="mt-0.5 text-foreground">{formatBps(stmt.shareBps)} ({stmt.shareBps} bps)</div>
                  </div>
                  <div>
                    <div className="text-[11px] font-sans text-[#6F6B64]">本人应付 (payable)</div>
                    <div className="mt-0.5 font-bold text-[#1F7A4D] dark:text-emerald-400">
                      {stmt.payable} {stmt.currency}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-sans text-[#6F6B64]">平台留存参考</div>
                    <div className="mt-0.5 text-[#6F6B64]">{stmt.platformRetained || "--"}</div>
                  </div>
                </div>

                {stmt.disputeReason && (
                  <div className="rounded-md border border-red-200 bg-red-50/70 dark:bg-red-950/30 px-3 py-2 text-xs text-red-800 dark:text-red-300">
                    异议冻结原因：{stmt.disputeReason}
                  </div>
                )}

                {disputeTarget?.id === stmt.id && (
                  <form
                    onSubmit={handleSubmitDispute}
                    data-testid={`dispute-form-${stmt.id}`}
                    className="pt-3 border-t border-[#E4E2DD] dark:border-border flex flex-col sm:flex-row gap-2"
                  >
                    <Input
                      value={disputeReason}
                      onChange={(e) => setDisputeReason(e.target.value)}
                      placeholder="请输入异议原因（提交后该账单将立即冻结为 disputed）"
                      data-testid={`dispute-input-${stmt.id}`}
                      className="flex-1 text-xs"
                    />
                    <div className="flex gap-2">
                      <Button type="button" variant="outline" size="sm" onClick={() => setDisputeTarget(null)}>
                        取消
                      </Button>
                      <Button
                        type="submit"
                        size="sm"
                        disabled={busyId === stmt.id}
                        data-testid={`dispute-submit-${stmt.id}`}
                        className="bg-red-700 text-white hover:bg-red-800"
                      >
                        提交异议并冻结
                      </Button>
                    </div>
                  </form>
                )}
              </article>
            )
          })
        )}
      </div>
    </div>
  )
}
