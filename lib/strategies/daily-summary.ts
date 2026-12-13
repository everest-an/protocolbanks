import { prisma } from "@/lib/prisma"

interface ValidationRow {
  candidate: { name: string }
  family: string
  metrics: unknown
  passed: boolean
}

function metricNumber(metrics: Record<string, unknown>, key: string): number | null {
  const value = metrics[key]
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

function pct(value: number | null, digits = 1): string {
  if (value === null) return "—"
  return `${value >= 0 ? "+" : ""}${value.toFixed(digits)}%`
}

export interface DailySummaryResult {
  sent: boolean
  reason?: string
  text: string
}

export async function buildDailyStrategySummary(): Promise<string> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000)

  const [total, recent, curated, latestTournament, latestValidation, deploymentGroups] =
    await Promise.all([
      prisma.strategyCandidate.count(),
      prisma.strategyCandidate.count({ where: { discovered_at: { gte: since } } }),
      prisma.strategyCandidate.count({ where: { source_type: "curated" } }),
      prisma.strategyEvaluation.findFirst({
        where: { window_label: "full" },
        orderBy: { created_at: "desc" },
        select: { run_id: true, created_at: true },
      }),
      prisma.strategyEvaluation.findFirst({
        where: { window_label: "wf_summary" },
        orderBy: { created_at: "desc" },
        select: { run_id: true, created_at: true },
      }),
      prisma.strategyDeployment.groupBy({
        by: ["status", "stage"],
        _count: { _all: true },
      }),
    ])

  let tournamentLine = "尚無資料"
  if (latestTournament) {
    const [rows, passed] = await Promise.all([
      prisma.strategyEvaluation.count({ where: { run_id: latestTournament.run_id } }),
      prisma.strategyEvaluation.count({
        where: { run_id: latestTournament.run_id, window_label: "full", passed: true },
      }),
    ])
    tournamentLine = `${latestTournament.created_at.toISOString().slice(11, 16)} UTC · ${rows} 評估 · v1 過關 ${passed}`
  }

  let validationLines: string[] = ["尚無資料"]
  if (latestValidation) {
    const rows = (await prisma.strategyEvaluation.findMany({
      where: { run_id: latestValidation.run_id, window_label: "wf_summary" },
      select: {
        family: true,
        metrics: true,
        passed: true,
        candidate: { select: { name: true } },
      },
      orderBy: { family: "asc" },
    })) as ValidationRow[]

    validationLines = rows.map((row) => {
      const metrics = (row.metrics ?? {}) as Record<string, unknown>
      const status = row.passed ? "PASS" : "failed"
      return `- ${row.candidate.name}: ${status} · 2y ${pct(metricNumber(metrics, "oosReturnPct"))} · Sharpe ${metricNumber(metrics, "oosSharpe")?.toFixed(2) ?? "—"}`
    })
  }

  const activeDeployments = deploymentGroups
    .filter((group) => group.status === "active")
    .reduce((sum, group) => sum + group._count._all, 0)

  return [
    "📊 Protocol Banks · Strategy Lab 每日摘要",
    `時間：${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC`,
    "",
    "🔎 Discovery",
    `- 目錄總計：${total} 條（GitHub ${total - curated} / curated ${curated}）`,
    `- 24h 新增：${recent} 條`,
    "",
    "🏁 90 天賽馬",
    `- ${tournamentLine}`,
    "",
    "🧪 2 年 v2 驗證（Gate 2h）",
    ...validationLines,
    "",
    `🚦 可部署：${activeDeployments} 個 active deployment`,
    "",
    "https://www.protocolbanks.com/strategies",
  ].join("\n")
}

export async function sendDailyStrategySummary(): Promise<DailySummaryResult> {
  const text = await buildDailyStrategySummary()
  const token = process.env.TG_TOKEN
  const chatId = process.env.TG_CHAT_ID

  if (!token || !chatId) {
    return { sent: false, reason: "TG_TOKEN or TG_CHAT_ID missing", text }
  }

  // Telegram's limit is 4,096 characters; keep a safety margin.
  const chunks = text.match(/[\s\S]{1,3800}/g) ?? [text]
  for (const chunk of chunks) {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: chunk, disable_web_page_preview: true }),
    })
    if (!response.ok) {
      const detail = await response.text().catch(() => "")
      return {
        sent: false,
        reason: `Telegram ${response.status}: ${detail.slice(0, 160)}`,
        text,
      }
    }
  }

  return { sent: true, text }
}
