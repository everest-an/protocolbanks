import { NextResponse } from "next/server"
import {
  getStrategyLeaderboard,
  leaderboardFilename,
  leaderboardToCsv,
  parseLeaderboardQuery,
} from "@/lib/strategies/leaderboard"
import { buildLeaderboardPdf } from "@/lib/strategies/leaderboard-pdf"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"
export const maxDuration = 60

/**
 * GET /api/strategies/leaderboard/export?format=csv|pdf&window=30d&sort=score&limit=100
 *
 * Branded exports:
 *  - CSV carries ProtocolBANKS / website / logo metadata rows + the full table.
 *  - PDF is a landscape A4 report with logo, KPI cards, table, methodology and
 *    protocolbanks.com footer on every page.
 */
export async function GET(request: Request) {
  const url = new URL(request.url)
  const format = (url.searchParams.get("format") || "csv").toLowerCase()
  if (format !== "csv" && format !== "pdf") {
    return NextResponse.json({ error: "format must be csv or pdf" }, { status: 400 })
  }
  const query = parseLeaderboardQuery({
    window: url.searchParams.get("window"),
    sort: url.searchParams.get("sort"),
    limit: url.searchParams.get("limit") ?? "100",
  })

  try {
    const report = await getStrategyLeaderboard(query)
    const filename = leaderboardFilename(report, format)
    if (format === "csv") {
      return new NextResponse(leaderboardToCsv(report), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store",
        },
      })
    }

    const pdf = buildLeaderboardPdf(report)
    return new NextResponse(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": String(pdf.byteLength),
        "Cache-Control": "no-store",
      },
    })
  } catch (error) {
    console.error("[strategies/leaderboard/export] failed:", error)
    return NextResponse.json({ error: "Could not export strategy leaderboard" }, { status: 503 })
  }
}
