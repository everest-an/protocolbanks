import { jsPDF } from "jspdf"
import autoTable from "jspdf-autotable"
import {
  BRAND_HANDLE,
  BRAND_WEBSITE,
  LOGO_MARK_BASE64,
  LOGO_WORDMARK_BASE64,
} from "./report-brand"
import type { StrategyLeaderboard } from "./leaderboard"
import { MIN_RANKED_TRADES } from "./performance"

const PAGE_W = 841.89
const PAGE_H = 595.28
const M = 32
const CONTENT_W = PAGE_W - M * 2

const BG: [number, number, number] = [247, 246, 243]
const INK: [number, number, number] = [17, 17, 17]
const MUTED: [number, number, number] = [111, 107, 100]
const LINE: [number, number, number] = [228, 226, 221]
const RED: [number, number, number] = [180, 35, 24]
const GREEN: [number, number, number] = [46, 125, 50]

function fill(doc: jsPDF, color: [number, number, number]) {
  doc.setFillColor(color[0], color[1], color[2])
}

function stroke(doc: jsPDF, color: [number, number, number]) {
  doc.setDrawColor(color[0], color[1], color[2])
}

function textColor(doc: jsPDF, color: [number, number, number]) {
  doc.setTextColor(color[0], color[1], color[2])
}

function formatUsd(value: number): string {
  const abs = Math.abs(value)
  const body = abs.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return value < 0 ? `-$${body}` : `$${body}`
}

function formatPct(value: number | null, digits = 1): string {
  if (value === null || !Number.isFinite(value)) return "—"
  return `${value >= 0 ? "" : "-"}${Math.abs(value).toFixed(digits)}%`
}

function formatNum(value: number | null, digits = 2): string {
  if (value === null || !Number.isFinite(value)) return "—"
  return value.toFixed(digits)
}

function formatDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toISOString().replace("T", " ").slice(0, 16) + " UTC"
}

function median(values: number[]): number | null {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

function drawBackground(doc: jsPDF) {
  fill(doc, BG)
  doc.rect(0, 0, PAGE_W, PAGE_H, "F")
}

function drawBrandHeader(doc: jsPDF, report: StrategyLeaderboard, compact = false) {
  const top = compact ? 18 : 22
  const logoW = compact ? 100 : 126
  const logoH = logoW * (874 / 4635)
  doc.addImage(LOGO_WORDMARK_BASE64, "PNG", M, top, logoW, logoH)

  doc.setFont("helvetica", "bold")
  doc.setFontSize(compact ? 6.5 : 7.5)
  textColor(doc, MUTED)
  doc.text(
    `STRATEGY LEADERBOARD · ${report.window.toUpperCase()}`,
    PAGE_W - M,
    top + 5,
    { align: "right" },
  )
  doc.setFont("helvetica", "normal")
  doc.setFontSize(compact ? 6.5 : 7.5)
  doc.text(`${BRAND_WEBSITE.replace(/^https?:\/\//, "")} · ${BRAND_HANDLE}`, PAGE_W - M, top + 14, {
    align: "right",
  })

  const lineY = compact ? 44 : 52
  stroke(doc, LINE)
  doc.setLineWidth(0.6)
  doc.line(M, lineY, PAGE_W - M, lineY)

  if (!compact) {
    doc.setFont("helvetica", "bold")
    doc.setFontSize(22)
    textColor(doc, INK)
    doc.text("Strategy Performance Report", M, 80)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(8.5)
    textColor(doc, MUTED)
    doc.text(
      `Window ${report.window.toUpperCase()} · generated ${formatDate(report.generatedAt)} · sorted by ${report.sort} · paper and live results are labelled separately`,
      M,
      94,
    )
  }
}

function drawKpiCards(doc: jsPDF, report: StrategyLeaderboard) {
  const entries = report.entries
  const ranked = entries.filter((entry) => entry.ranked)
  const top = ranked[0] ?? null
  const totalPnl = entries.reduce((sum, entry) => sum + entry.metrics.netPnl, 0)
  const mddMedian = median(entries.map((entry) => entry.metrics.maxDrawdownPct))
  const gap = 10
  const cardW = (CONTENT_W - gap * 3) / 4
  const y = 108
  const h = 52
  const cards: Array<{ label: string; value: string; sub: string; color?: [number, number, number] }> = [
    {
      label: "RANKED STRATEGIES",
      value: `${ranked.length} / ${entries.length}`,
      sub: `non-fallback + ≥ ${MIN_RANKED_TRADES} closed trades`,
    },
    {
      label: "TOP STRATEGY",
      value: top ? top.name : "—",
      sub: top ? `score ${formatNum(top.metrics.riskAdjustedScore, 3)} · ${top.family}` : "no ranked strategies yet",
    },
    {
      label: `TOTAL NET PNL · ${report.window.toUpperCase()}`,
      value: formatUsd(totalPnl),
      sub: "sum of closed TradeRecord.pnl (net)",
      color: totalPnl < 0 ? RED : totalPnl > 0 ? GREEN : INK,
    },
    {
      label: "MEDIAN MAX DRAWDOWN",
      value: formatPct(mddMedian),
      sub: "peak-to-trough on equity curve",
    },
  ]

  cards.forEach((card, index) => {
    const x = M + index * (cardW + gap)
    fill(doc, [255, 255, 255])
    stroke(doc, LINE)
    doc.setLineWidth(0.5)
    doc.roundedRect(x, y, cardW, h, 4, 4, "FD")

    doc.setFont("helvetica", "bold")
    doc.setFontSize(6.3)
    doc.setCharSpace(0.9)
    textColor(doc, MUTED)
    doc.text(card.label, x + 10, y + 13)
    doc.setCharSpace(0)

    textColor(doc, card.color ?? INK)
    const valueSize = index === 1 ? 10.5 : 15
    doc.setFontSize(valueSize)
    doc.setFont("helvetica", "bold")
    const value = card.value.length > 27 ? card.value.slice(0, 26) + "…" : card.value
    doc.text(value, x + 10, y + 31)

    doc.setFont("helvetica", "normal")
    doc.setFontSize(6.8)
    textColor(doc, MUTED)
    const sub = card.sub.length > 52 ? card.sub.slice(0, 51) + "…" : card.sub
    doc.text(sub, x + 10, y + 42)
  })
}

function drawFooter(doc: jsPDF, report: StrategyLeaderboard) {
  const total = doc.getNumberOfPages()
  const date = formatDate(report.generatedAt).slice(0, 10)
  for (let page = 1; page <= total; page++) {
    doc.setPage(page)
    stroke(doc, LINE)
    doc.setLineWidth(0.5)
    doc.line(M, PAGE_H - 36, PAGE_W - M, PAGE_H - 36)

    doc.addImage(LOGO_MARK_BASE64, "PNG", M, PAGE_H - 31, 10, 10)
    doc.setFont("helvetica", "bold")
    doc.setFontSize(6.5)
    textColor(doc, INK)
    doc.text("ProtocolBANKS", M + 14, PAGE_H - 24)
    const brandWidth = doc.getTextWidth("ProtocolBANKS")
    doc.setFont("helvetica", "normal")
    textColor(doc, MUTED)
    doc.text(
      `  ·  ${BRAND_WEBSITE.replace(/^https?:\/\//, "")}  ·  ${BRAND_HANDLE}`,
      M + 14 + brandWidth,
      PAGE_H - 24,
    )
    doc.text(`Generated ${date}  ·  Page ${page} of ${total}`, PAGE_W - M, PAGE_H - 24, { align: "right" })
    doc.setFontSize(5.8)
    doc.text("Past performance is not a guarantee of future results. This report is server-computed and informational only.", M, PAGE_H - 14)
  }
}

function drawMethodologyBox(doc: jsPDF, report: StrategyLeaderboard, startY: number): number {
  const padding = 12
  const textW = CONTENT_W - padding * 2
  doc.setFont("helvetica", "normal")
  doc.setFontSize(7.2)
  const methodLines = doc.splitTextToSize(report.methodology, textW) as string[]
  const disclaimLines = doc.splitTextToSize(report.disclaimer, textW) as string[]
  const boxH = padding + 12 + methodLines.length * 9.2 + 6 + disclaimLines.length * 8.8 + padding
  let y = startY
  if (y + boxH > PAGE_H - 48) {
    doc.addPage()
    drawBackground(doc)
    drawBrandHeader(doc, report, true)
    y = 58
  }

  fill(doc, [255, 255, 255])
  stroke(doc, LINE)
  doc.setLineWidth(0.5)
  doc.roundedRect(M, y, CONTENT_W, boxH, 4, 4, "FD")

  doc.setFont("helvetica", "bold")
  doc.setFontSize(6.5)
  doc.setCharSpace(0.9)
  textColor(doc, MUTED)
  doc.text("METHODOLOGY & RISK DISCLOSURE", M + padding, y + padding + 3)
  doc.setCharSpace(0)

  let cursor = y + padding + 15
  doc.setFont("helvetica", "normal")
  doc.setFontSize(7.2)
  textColor(doc, INK)
  for (const line of methodLines) {
    doc.text(line, M + padding, cursor)
    cursor += 9.2
  }
  cursor += 4
  doc.setFontSize(7)
  textColor(doc, MUTED)
  for (const line of disclaimLines) {
    doc.text(line, M + padding, cursor)
    cursor += 8.8
  }
  return y + boxH
}

export function buildLeaderboardPdf(report: StrategyLeaderboard): Uint8Array {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4", compress: true })
  doc.setProperties({
    title: `ProtocolBANKS Strategy Leaderboard — ${report.window}`,
    author: "ProtocolBANKS",
    subject: "Server-computed strategy performance report",
    creator: "ProtocolBANKS · protocolbanks.com",
  })

  drawBackground(doc)
  drawBrandHeader(doc, report, false)
  drawKpiCards(doc, report)

  const body = report.entries.map((entry) => {
    const m = entry.metrics
    return [
      entry.rank ?? "—",
      entry.name,
      entry.family,
      entry.stage,
      formatUsd(m.netPnl),
      formatPct(m.roiPct),
      formatPct(m.maxDrawdownPct),
      formatNum(m.sharpe),
      formatPct(m.winRate),
      formatNum(m.profitFactor),
      String(m.trades),
      formatNum(m.confidence, 2),
      formatNum(m.riskAdjustedScore, 3),
    ]
  })

  autoTable(doc, {
    startY: 172,
    margin: { left: M, right: M, top: 62, bottom: 46 },
    head: [["#", "Strategy", "Family", "Stage", "Net PnL", "ROI", "Max DD", "Sharpe", "Win %", "PF", "Trades", "Conf.", "Score"]],
    body: body.length ? body : [["—", "No platform strategies yet", "", "", "", "", "", "", "", "", "", "", ""]],
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 7,
      cellPadding: { top: 3.4, bottom: 3.4, left: 4, right: 4 },
      textColor: INK,
      lineColor: LINE,
      lineWidth: 0.35,
      overflow: "ellipsize",
      valign: "middle",
    },
    headStyles: {
      fillColor: INK,
      textColor: BG,
      fontStyle: "bold",
      fontSize: 6.4,
      lineColor: INK,
      lineWidth: 0.35,
      halign: "left",
    },
    alternateRowStyles: { fillColor: [252, 251, 249] },
    columnStyles: {
      0: { cellWidth: 22, halign: "right", fontStyle: "bold" },
      1: { minCellWidth: 120 },
      2: { cellWidth: 78 },
      3: { cellWidth: 44 },
      4: { cellWidth: 62, halign: "right" },
      5: { cellWidth: 48, halign: "right" },
      6: { cellWidth: 46, halign: "right" },
      7: { cellWidth: 42, halign: "right" },
      8: { cellWidth: 42, halign: "right" },
      9: { cellWidth: 34, halign: "right" },
      10: { cellWidth: 36, halign: "right" },
      11: { cellWidth: 38, halign: "right" },
      12: { cellWidth: 44, halign: "right", fontStyle: "bold" },
    },
    didParseCell: (data) => {
      if (data.section !== "body") return
      const entry = report.entries[data.row.index]
      if (!entry) {
        if (data.column.index === 1) data.cell.styles.textColor = MUTED
        return
      }
      if (!entry.ranked) {
        data.cell.styles.textColor = MUTED
        return
      }
      if (data.column.index === 4) {
        data.cell.styles.textColor = entry.metrics.netPnl < 0 ? RED : entry.metrics.netPnl > 0 ? GREEN : INK
      }
      if (data.column.index === 5) {
        data.cell.styles.textColor = (entry.metrics.roiPct ?? 0) < 0 ? RED : INK
      }
      if (data.column.index === 12) {
        data.cell.styles.textColor = INK
      }
    },
    didDrawPage: (data) => {
      if (data.pageNumber > 1) {
        drawBackground(doc)
        drawBrandHeader(doc, report, true)
      }
    },
  })

  const lastY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 360
  drawMethodologyBox(doc, report, lastY + 12)
  drawFooter(doc, report)
  return new Uint8Array(doc.output("arraybuffer"))
}
