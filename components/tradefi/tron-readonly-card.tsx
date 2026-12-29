"use client"

import { useState, useEffect, useCallback } from "react"
import {
  Wallet,
  RefreshCw,
  AlertTriangle,
  Copy,
  Check,
  ShieldCheck,
  Unlink,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { tradefiClient } from "@/lib/tradefi/client"
import {
  getMockWalletScenario,
  isTradefiMockEnabled,
  setMockWalletScenario,
  TradefiApiError,
  type MockWalletScenario,
} from "@/lib/tradefi/mock-adapter"
import type { TronWalletReadonly } from "@/lib/tradefi/types"
import { formatUsdt, formatUtcTimestamp } from "@/lib/tradefi/format"

interface TronReadonlyCardProps {
  compact?: boolean
  onWalletLoaded?: (wallet: TronWalletReadonly | null, errorCode: string | null) => void
}

export function TronReadonlyCard({ compact = false, onWalletLoaded }: TronReadonlyCardProps) {
  const [wallet, setWallet] = useState<TronWalletReadonly | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorCode, setErrorCode] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [scenario, setScenario] = useState<MockWalletScenario>("connected_nile")
  const mockEnabled = isTradefiMockEnabled()

  const loadWallet = useCallback(async () => {
    setLoading(true)
    setErrorCode(null)
    setErrorMsg(null)
    try {
      const res = await tradefiClient.getTronWallet()
      setWallet(res.data)
      onWalletLoaded?.(res.data, null)
    } catch (err) {
      setWallet(null)
      if (err instanceof TradefiApiError) {
        setErrorCode(err.code)
        setErrorMsg(err.message)
        onWalletLoaded?.(null, err.code)
      } else {
        setErrorCode("UNKNOWN_ERROR")
        setErrorMsg("无法读取 TRON 只读钱包状态，请稍后重试。")
        onWalletLoaded?.(null, "UNKNOWN_ERROR")
      }
    } finally {
      setLoading(false)
    }
  }, [onWalletLoaded])

  useEffect(() => {
    if (mockEnabled) {
      setScenario(getMockWalletScenario())
    }
    void loadWallet()
  }, [loadWallet, mockEnabled])

  const handleScenarioChange = (next: MockWalletScenario) => {
    setMockWalletScenario(next)
    setScenario(next)
    void loadWallet()
  }

  const handleCopy = async () => {
    if (!wallet?.address) return
    try {
      await navigator.clipboard.writeText(wallet.address)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // ignore clipboard errors
    }
  }

  const isWrongChain = wallet !== null && wallet.network !== "tron-nile"

  return (
    <section
      data-testid="tron-readonly-card"
      aria-label="TronLink 只读钱包状态"
      className="rounded-lg border border-[#E4E2DD] dark:border-border bg-white dark:bg-card p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-md border border-[#E4E2DD] dark:border-border bg-[#F7F6F3] dark:bg-secondary">
            <Wallet className="h-4 w-4 text-foreground" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-medium text-foreground">TronLink 只读钱包</h3>
              <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-secondary text-[#6F6B64] dark:text-muted-foreground">
                READONLY
              </span>
            </div>
            <p className="text-xs text-[#6F6B64] dark:text-muted-foreground">
              独立链上视图 · 余额绝不计入模拟资产 · 不请求主网签名
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void loadWallet()}
          disabled={loading}
          className="h-8 px-2.5 text-xs"
        >
          <RefreshCw className={`h-3.5 w-3.5 mr-1 ${loading ? "animate-spin" : ""}`} />
          刷新
        </Button>
      </div>

      {loading ? (
        <div className="space-y-2 py-2" data-testid="tron-wallet-loading">
          <div className="h-5 w-40 rounded bg-neutral-100 dark:bg-secondary animate-pulse" />
          <div className="h-4 w-64 rounded bg-neutral-100 dark:bg-secondary animate-pulse" />
        </div>
      ) : errorCode === "WALLET_UNBOUND" ? (
        <div
          data-testid="tron-wallet-unbound"
          className="rounded-md border border-dashed border-[#E4E2DD] dark:border-border bg-[#F7F6F3] dark:bg-secondary/40 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <Unlink className="h-4 w-4 text-[#6F6B64] mt-0.5 shrink-0" />
            <div className="text-xs space-y-0.5">
              <p className="font-medium text-foreground">未绑定 TronLink 钱包（状态：未连接）</p>
              <p className="text-[#6F6B64] dark:text-muted-foreground">
                {errorMsg || "未连接时不显示余额为 0；您仍可匿名体验全部模拟跟随功能。"}
              </p>
            </div>
          </div>
          <span className="font-mono text-xs text-[#6F6B64] shrink-0">余额：--</span>
        </div>
      ) : errorCode ? (
        <div
          data-testid="tron-wallet-error"
          className="rounded-md border border-amber-300/70 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-xs">
            <AlertTriangle className="h-4 w-4 text-[#8A6116] dark:text-amber-400 mt-0.5 shrink-0" />
            <div>
              <p className="font-medium text-foreground">只读节点暂不可用（{errorCode}）</p>
              <p className="text-[#6F6B64] dark:text-muted-foreground">{errorMsg}</p>
            </div>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={() => void loadWallet()} className="h-8 text-xs shrink-0">
            重试查询
          </Button>
        </div>
      ) : wallet ? (
        <div className="space-y-3" data-testid="tron-wallet-connected">
          {isWrongChain && (
            <div
              data-testid="tron-wrong-chain-warning"
              className="rounded-md border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-800 dark:text-red-300 flex items-start gap-2"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                当前网络为 <strong className="font-mono">{wallet.network}</strong>（非 Nile 测试网）。首期禁止主网交易签名，测试领取预览已自动禁用。
              </span>
            </div>
          )}

          <div className={`grid gap-3 ${compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-4"}`}>
            <div>
              <div className="text-[11px] font-mono uppercase text-[#6F6B64] dark:text-muted-foreground">
                只读余额 ({wallet.token})
              </div>
              <div className="mt-1 font-mono text-base font-medium tabular-nums text-foreground">
                {formatUsdt(wallet.balance, { decimals: 2, showUnit: false })} {wallet.token}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-mono uppercase text-[#6F6B64] dark:text-muted-foreground">
                网络
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-sm font-mono">
                <ShieldCheck
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isWrongChain ? "text-red-600" : "text-[#1F7A4D] dark:text-emerald-400"
                  }`}
                />
                <span className={isWrongChain ? "text-red-700 dark:text-red-400 font-medium" : "text-foreground"}>
                  {wallet.network}
                </span>
              </div>
            </div>

            <div>
              <div className="text-[11px] font-mono uppercase text-[#6F6B64] dark:text-muted-foreground">
                地址
              </div>
              <div className="mt-1 flex items-center gap-1">
                <span className="font-mono text-xs text-foreground truncate max-w-[125px]" title={wallet.address}>
                  {wallet.address.slice(0, 6)}…{wallet.address.slice(-4)}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  aria-label="复制钱包地址"
                  className="inline-flex h-6 w-6 items-center justify-center rounded hover:bg-neutral-100 dark:hover:bg-secondary text-muted-foreground"
                >
                  {copied ? <Check className="h-3 w-3 text-[#1F7A4D]" /> : <Copy className="h-3 w-3" />}
                </button>
              </div>
            </div>

            <div>
              <div className="text-[11px] font-mono uppercase text-[#6F6B64] dark:text-muted-foreground">
                区块 / 更新时间
              </div>
              <div className="mt-1 font-mono text-xs tabular-nums text-foreground">
                #{wallet.blockHeight.toLocaleString("en-US")}
              </div>
              <div className="font-mono text-[10px] text-[#6F6B64] dark:text-muted-foreground">
                {formatUtcTimestamp(wallet.asOf)}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Dev-only scenario switcher for deterministic QA / Playwright verification */}
      {mockEnabled && (
        <div className="mt-3 pt-3 border-t border-[#E4E2DD] dark:border-border flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="font-mono text-[#6F6B64] dark:text-muted-foreground mr-1">[ 测试钱包场景 ]:</span>
          {(
            [
              { id: "connected_nile", label: "Nile 正常" },
              { id: "unbound", label: "未绑定 (409)" },
              { id: "wrong_chain", label: "主网不符" },
              { id: "address_mismatch", label: "地址切换不符" },
              { id: "unavailable", label: "节点异常 (503)" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`mock-wallet-scenario-${item.id}`}
              onClick={() => handleScenarioChange(item.id)}
              className={`px-2 py-1 rounded font-mono transition-colors ${
                scenario === item.id
                  ? "bg-neutral-900 text-white dark:bg-primary dark:text-primary-foreground"
                  : "bg-[#F7F6F3] dark:bg-secondary text-[#6F6B64] dark:text-muted-foreground hover:text-foreground"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
