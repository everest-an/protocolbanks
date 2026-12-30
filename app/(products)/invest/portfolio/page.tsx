"use client"

import { useEffect, useState, useCallback } from "react"
import Link from "next/link"
import {
  RefreshCw,
  ArrowUpRight,
  ArrowDownRight,
  AlertTriangle,
  ExternalLink,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { tradefiClient } from "@/lib/tradefi/client"
import type {
  LedgerEntry,
  Portfolio,
  TradeFill,
  TradeOrder,
} from "@/lib/tradefi/types"
import {
  asArray,
  formatBtc,
  formatUsdt,
  formatUtcTimestamp,
  pnlDirection,
} from "@/lib/tradefi/format"
import { TronReadonlyCard } from "@/components/tradefi/tron-readonly-card"

type PortfolioTab = "positions" | "fills" | "orders" | "ledger"

export default function InvestPortfolioPage() {
  const [tab, setTab] = useState<PortfolioTab>("positions")
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null)
  const [orders, setOrders] = useState<TradeOrder[]>([])
  const [fills, setFills] = useState<TradeFill[]>([])
  const [ledger, setLedger] = useState<LedgerEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadAll = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [pRes, oRes, fRes, lRes] = await Promise.all([
        tradefiClient.getPortfolio(),
        tradefiClient.listOrders(),
        tradefiClient.listFills(),
        tradefiClient.listLedger(),
      ])
      setPortfolio(pRes.data)
      setOrders(asArray(oRes.data.items))
      setFills(asArray(fRes.data.items))
      setLedger(asArray(lRes.data.items))
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载持仓与流水失败，请稍后重试。")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const netDir = pnlDirection(portfolio?.netPnl)

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6F6B64]">
            [ tradefi · paper positions &amp; ledger ]
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            持仓、成交与资金流水
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#6F6B64]">
            只按实际成交记账（拒单 0 费用，部分成交按实扣费）；所有金额保留 6 位 USDT / 8 位 BTC 精度。
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => void loadAll()} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
          刷新账本
        </Button>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-800 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {error}
          </span>
          <Button type="button" size="sm" variant="outline" onClick={() => void loadAll()}>
            重试
          </Button>
        </div>
      )}

      {/* Account Summary Strip */}
      {portfolio && (
        <section className="grid grid-cols-2 lg:grid-cols-5 gap-3" data-testid="portfolio-summary-strip">
          <div className="rounded-lg border border-[#E4E2DD] dark:border-border bg-white dark:bg-card p-4">
            <div className="text-[11px] text-[#6F6B64]">模拟净资产 (Equity)</div>
            <div className="mt-1 font-mono text-base font-bold tabular-nums">{portfolio.equity} USDT</div>
          </div>
          <div className="rounded-lg border border-[#E4E2DD] dark:border-border bg-white dark:bg-card p-4">
            <div className="text-[11px] text-[#6F6B64]">可用预算 (Available)</div>
            <div className="mt-1 font-mono text-base font-medium tabular-nums">{portfolio.availableCash} USDT</div>
          </div>
          <div className="rounded-lg border border-[#E4E2DD] dark:border-border bg-white dark:bg-card p-4">
            <div className="text-[11px] text-[#6F6B64]">已隔离预占 (Reserved)</div>
            <div className="mt-1 font-mono text-base font-medium tabular-nums">{portfolio.reservedCash} USDT</div>
          </div>
          <div className="rounded-lg border border-[#E4E2DD] dark:border-border bg-white dark:bg-card p-4">
            <div className="text-[11px] text-[#6F6B64]">净盈亏 (扣费后)</div>
            <div
              className={`mt-1 inline-flex items-center gap-0.5 font-mono text-base font-bold tabular-nums ${
                netDir === "up"
                  ? "text-[#1F7A4D] dark:text-emerald-400"
                  : netDir === "down"
                    ? "text-red-700 dark:text-red-400"
                    : "text-foreground"
              }`}
            >
              {netDir === "up" && <ArrowUpRight className="h-4 w-4" />}
              {netDir === "down" && <ArrowDownRight className="h-4 w-4" />}
              <span>{formatUsdt(portfolio.netPnl, { signed: true, decimals: 6 })}</span>
            </div>
          </div>
          <div className="col-span-2 lg:col-span-1 rounded-lg border border-[#E4E2DD] dark:border-border bg-white dark:bg-card p-4">
            <div className="text-[11px] text-[#6F6B64]">累计模拟费用</div>
            <div className="mt-1 font-mono text-base font-medium tabular-nums text-[#8A6116] dark:text-amber-400">
              {portfolio.fees} USDT
            </div>
          </div>
        </section>
      )}

      {/* Tabs */}
      <section className="rounded-xl border border-[#E4E2DD] dark:border-border bg-white dark:bg-card overflow-hidden">
        <div className="border-b border-[#E4E2DD] dark:border-border px-4 pt-3 flex items-center gap-1 overflow-x-auto">
          {(
            [
              { id: "positions", label: `当前持仓 (${portfolio?.positions?.length ?? 0})` },
              { id: "fills", label: `实际成交 (${fills.length})` },
              { id: "orders", label: `委托记录 (${orders.length})` },
              { id: "ledger", label: `资金流水 (${ledger.length})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`portfolio-tab-${item.id}`}
              onClick={() => setTab(item.id)}
              className={`px-3 py-2 text-xs font-medium whitespace-nowrap border-b-2 transition-colors min-h-[40px] ${
                tab === item.id
                  ? "border-neutral-900 text-foreground dark:border-primary"
                  : "border-transparent text-[#6F6B64] hover:text-foreground"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="p-4 sm:p-5 overflow-x-auto">
          {loading ? (
            <div className="h-40 rounded bg-neutral-100 dark:bg-secondary animate-pulse" />
          ) : tab === "positions" ? (
            !portfolio || asArray(portfolio.positions).length === 0 ? (
              <p className="text-sm text-[#6F6B64] py-8 text-center">当前无未平仓现货持仓。</p>
            ) : (
              <table className="w-full text-xs text-left" data-testid="portfolio-positions-table">
                <thead>
                  <tr className="border-b border-[#E4E2DD] dark:border-border text-[#6F6B64] font-mono">
                    <th className="py-2 pr-3">交易对</th>
                    <th className="py-2 px-3">关联跟随</th>
                    <th className="py-2 px-3">持仓数量 (BTC)</th>
                    <th className="py-2 px-3">标记价格 (USDT)</th>
                    <th className="py-2 pl-3 text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E2DD] dark:divide-border font-mono tabular-nums">
                  {asArray(portfolio.positions).map((pos) => (
                    <tr key={`${pos.followId}-${pos.symbol}`}>
                      <td className="py-3 pr-3 font-medium text-foreground">{pos.symbol}</td>
                      <td className="py-3 px-3 text-[#6F6B64]">{pos.followId}</td>
                      <td className="py-3 px-3 text-foreground">{formatBtc(pos.qty)}</td>
                      <td className="py-3 px-3">{pos.mark}</td>
                      <td className="py-3 pl-3 text-right">
                        <Link
                          href={`/invest/follows/${pos.followId}`}
                          className="inline-flex items-center gap-1 text-primary hover:underline font-sans"
                        >
                          查看跟随
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          ) : tab === "fills" ? (
            fills.length === 0 ? (
              <p className="text-sm text-[#6F6B64] py-8 text-center">暂无实际成交记录。</p>
            ) : (
            <table className="w-full text-xs text-left" data-testid="portfolio-fills-table">
              <thead>
                <tr className="border-b border-[#E4E2DD] dark:border-border text-[#6F6B64] font-mono">
                  <th className="py-2 pr-3">成交编号</th>
                  <th className="py-2 px-3">订单</th>
                  <th className="py-2 px-3">数量 (BTC)</th>
                  <th className="py-2 px-3">成交价 (USDT)</th>
                  <th className="py-2 px-3">平台费 (2 bps)</th>
                  <th className="py-2 px-3">场所费</th>
                  <th className="py-2 pl-3 text-right">时间 (UTC)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E2DD] dark:divide-border font-mono tabular-nums">
                {fills.map((f) => (
                  <tr key={f.id}>
                    <td className="py-2.5 pr-3 text-foreground">{f.id}</td>
                    <td className="py-2.5 px-3 text-[#6F6B64]">{f.orderId}</td>
                    <td className="py-2.5 px-3">{f.qty}</td>
                    <td className="py-2.5 px-3">{f.price}</td>
                    <td className="py-2.5 px-3 text-[#8A6116]">{f.serviceFee}</td>
                    <td className="py-2.5 px-3 text-[#6F6B64]">{f.venueFee}</td>
                    <td className="py-2.5 pl-3 text-right text-[#6F6B64]">{formatUtcTimestamp(f.at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            )
          ) : tab === "orders" ? (
            orders.length === 0 ? (
              <p className="text-sm text-[#6F6B64] py-8 text-center">暂无委托记录。</p>
            ) : (
            <table className="w-full text-xs text-left" data-testid="portfolio-orders-table">
              <thead>
                <tr className="border-b border-[#E4E2DD] dark:border-border text-[#6F6B64] font-mono">
                  <th className="py-2 pr-3">订单编号</th>
                  <th className="py-2 px-3">跟随 ID</th>
                  <th className="py-2 px-3">方向</th>
                  <th className="py-2 px-3">委托量</th>
                  <th className="py-2 px-3">已成交量</th>
                  <th className="py-2 pl-3 text-right">状态</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E2DD] dark:divide-border font-mono tabular-nums">
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className="py-2.5 pr-3 text-foreground">{o.id}</td>
                    <td className="py-2.5 px-3 text-[#6F6B64]">{o.followId}</td>
                    <td className="py-2.5 px-3 uppercase">{o.side}</td>
                    <td className="py-2.5 px-3">{o.qty}</td>
                    <td className="py-2.5 px-3">{o.filledQty}</td>
                    <td className="py-2.5 pl-3 text-right">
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
            )
          ) : ledger.length === 0 ? (
              <p className="text-sm text-[#6F6B64] py-8 text-center">暂无资金流水。</p>
          ) : (
            <table className="w-full text-xs text-left" data-testid="portfolio-ledger-table">
              <thead>
                <tr className="border-b border-[#E4E2DD] dark:border-border text-[#6F6B64] font-mono">
                  <th className="py-2 pr-3">流水编号</th>
                  <th className="py-2 px-3">类型</th>
                  <th className="py-2 px-3">币种</th>
                  <th className="py-2 px-3">变动额</th>
                  <th className="py-2 px-3">关联成交</th>
                  <th className="py-2 pl-3 text-right">时间 (UTC)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E2DD] dark:divide-border font-mono tabular-nums">
                {ledger.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2.5 pr-3 text-foreground">{l.id}</td>
                    <td className="py-2.5 px-3 text-[#6F6B64]">{l.type}</td>
                    <td className="py-2.5 px-3">{l.asset}</td>
                    <td
                      className={`py-2.5 px-3 font-medium ${
                        l.delta.startsWith("-") ? "text-red-700 dark:text-red-400" : "text-[#1F7A4D] dark:text-emerald-400"
                      }`}
                    >
                      {l.delta}
                    </td>
                    <td className="py-2.5 px-3 text-[#6F6B64]">{l.fillId || "--"}</td>
                    <td className="py-2.5 pl-3 text-right text-[#6F6B64]">{formatUtcTimestamp(l.at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Independent TRON Readonly Card */}
      <TronReadonlyCard />
    </div>
  )
}
