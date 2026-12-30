/**
 * Formatting utilities for TradeFi financial figures.
 * Per API.md & I1a contract hardening:
 * - USDT amounts are 6-decimal strings; BTC quantities are 8-decimal strings; ratios are integer bps (10000 = 100%).
 * - Display rounding must NEVER be written back to state or API requests.
 * - Missing metrics/fields (null/undefined) MUST display "--" or "暂无数据", NEVER fake "0" or "low risk".
 * - Color is never the sole indicator of PnL (always pair with +/- sign and directional label/icon).
 */

import type { StrategyRisk, StrategySource } from "./types"

export function formatBps(bps: number | null | undefined, options?: { signed?: boolean }): string {
  if (bps === null || bps === undefined || !Number.isFinite(bps)) {
    return "--"
  }
  const pct = bps / 100
  const abs = Math.abs(pct).toFixed(2)
  if (options?.signed) {
    if (bps > 0) return `+${abs}%`
    if (bps < 0) return `-${abs}%`
    return `0.00%`
  }
  return `${pct < 0 ? "-" : ""}${abs}%`
}

export function formatUsdt(
  amount: string | null | undefined,
  options?: { signed?: boolean; decimals?: number; showUnit?: boolean },
): string {
  if (amount === null || amount === undefined || amount.trim() === "") {
    return "--"
  }
  const num = Number(amount)
  if (!Number.isFinite(num)) return "--"
  const decimals = options?.decimals ?? 2
  const absFormatted = Math.abs(num).toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
  let prefix = ""
  if (options?.signed) {
    if (num > 0) prefix = "+"
    else if (num < 0) prefix = "-"
  } else if (num < 0) {
    prefix = "-"
  }
  const unit = options?.showUnit === false ? "" : " USDT"
  return `${prefix}${absFormatted}${unit}`
}

export function formatExactDecimal(amount: string | null | undefined, unit?: string): string {
  if (amount === null || amount === undefined || amount.trim() === "") {
    return "--"
  }
  return unit ? `${amount} ${unit}` : amount
}

export function formatBtc(qty: string | null | undefined, showUnit = true): string {
  if (qty === null || qty === undefined || qty.trim() === "") {
    return "--"
  }
  const num = Number(qty)
  if (!Number.isFinite(num)) return "--"
  return showUnit ? `${qty} BTC` : qty
}

export function formatDateOnly(iso: string | null | undefined): string {
  if (!iso || typeof iso !== "string") return "暂无数据"
  const trimmed = iso.trim()
  if (trimmed.length < 10) return "暂无数据"
  const date = new Date(trimmed)
  if (Number.isNaN(date.getTime())) return "暂无数据"
  return trimmed.slice(0, 10)
}

export function formatDays(days: number | null | undefined): string {
  if (days === null || days === undefined || !Number.isFinite(days)) {
    return "暂无数据"
  }
  return `${days} 天`
}

export function formatFeeBps(
  feeBps: number | null | undefined,
): { pct: string; bpsLabel: string | null } {
  if (feeBps === null || feeBps === undefined || !Number.isFinite(feeBps)) {
    return { pct: "暂无数据", bpsLabel: null }
  }
  return {
    pct: `${(feeBps / 100).toFixed(2)}%`,
    bpsLabel: `${feeBps} bps`,
  }
}

export function formatAuthorName(
  leaderName: string | null | undefined,
  leaderId: string | null | undefined,
): string {
  if (leaderName && leaderName.trim()) return leaderName.trim()
  if (leaderId && leaderId.trim()) return leaderId.trim()
  return "作者暂无数据"
}

export function formatCreatorStrategiesHeading(displayName?: string | null): string {
  const trimmed = typeof displayName === "string" ? displayName.trim() : ""
  if (!trimmed) return "我的策略"
  return `${trimmed} 的策略版本`
}

export function formatUtcTimestamp(iso: string | null | undefined): string {
  if (!iso) return "暂无数据"
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return "暂无数据"
  const yyyy = date.getUTCFullYear()
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0")
  const dd = String(date.getUTCDate()).padStart(2, "0")
  const hh = String(date.getUTCHours()).padStart(2, "0")
  const min = String(date.getUTCMinutes()).padStart(2, "0")
  return `${yyyy}-${mm}-${dd} ${hh}:${min} UTC`
}

export function isStaleTimestamp(iso: string | null | undefined, maxAgeMs = 1000 * 60 * 60 * 24): boolean {
  if (!iso) return false
  const ts = Date.parse(iso)
  if (Number.isNaN(ts)) return false
  return Date.now() - ts > maxAgeMs
}

export function pnlDirection(value: string | number | null | undefined): "up" | "down" | "flat" | "missing" {
  if (value === null || value === undefined || value === "") return "missing"
  const num = typeof value === "number" ? value : Number(value)
  if (!Number.isFinite(num)) return "missing"
  if (num > 0) return "up"
  if (num < 0) return "down"
  return "flat"
}

export function riskLabel(
  risk: StrategyRisk | string | null | undefined,
): { label: string; tone: "ok" | "warn" | "danger" | "missing" } {
  switch (risk) {
    case "low":
      return { label: "低风险 · Low", tone: "ok" }
    case "medium":
      return { label: "中风险 · Medium", tone: "warn" }
    case "high":
      return { label: "高风险 · High", tone: "danger" }
    default:
      return { label: "风险暂无数据", tone: "missing" }
  }
}

export function sourceLabel(source: StrategySource | string | null | undefined): string {
  switch (source) {
    case "backtest":
      return "回测样本 · Backtest"
    case "paper":
      return "模拟实盘 · Paper"
    case "testnet":
      return "测试网 · Testnet"
    default:
      return "来源暂无数据"
  }
}

/**
 * Compute estimated max single-order fee in 6-decimal USDT string (floor to 6 decimals),
 * strictly matching API.md: floor(maxOrder * feeBps / 10000) to 6 decimals.
 */
export function computeEstimatedOrderFee(maxOrderUsdt: string, feeBps: number): string {
  const maxOrder = Number(maxOrderUsdt)
  if (!Number.isFinite(maxOrder) || maxOrder <= 0 || !Number.isFinite(feeBps) || feeBps < 0) {
    return "0.000000"
  }
  const rawMicros = Math.floor((maxOrder * 1_000_000 * feeBps) / 10_000)
  return (rawMicros / 1_000_000).toFixed(6)
}

/**
 * R5 纵深防御：契约外 null/undefined 数组字段兜底为空数组，防 .length/.map 崩页。
 */
export function asArray<T>(value: T[] | null | undefined): T[] {
  return Array.isArray(value) ? value : []
}
