import { NextResponse } from "next/server"
import { leaderboardToCsv } from "@/lib/strategies/leaderboard"
import { buildLeaderboardPdf } from "@/lib/strategies/leaderboard-pdf"
import {
  getPublicStrategyProfile,
  profileToReport,
  strategyProfileFilename,
} from "@/lib/strategies/profile"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"
export const maxDuration = 60

/**
 * GET /api/strategies/public/[slug]/export?format=csv|pdf&window=30d
 *
 * Per-strategy branded report built from the same CSV/PDF builders as the
 * leaderboard. Requires a public/unlisted definition with an active
 * performance record; otherwise returns 404.
 */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const url = new URL(request.url)
  const format = (url.searchParams.get("format") || "pdf").toLowerCase()
  if (format !== "csv" && format !== "pdf") {
    return NextResponse.json({ error: "format must be csv or pdf" }, { status: 400 })
  }

  try {
    const profile = await getPublicStrategyProfile(slug, {
      window: url.searchParams.get("window"),
    })
    if (!profile) {
      return NextResponse.json({ error: "Strategy not found" }, { status: 404 })
    }
    const report = profileToReport(profile)
    if (!report) {
      return NextResponse.json(
        { error: "No active performance record is available for this strategy yet" },
        { status: 404 },
      )
    }
    const filename = strategyProfileFilename(slug, profile.window, profile.generatedAt, format)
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
    console.error("[strategies/public/export] failed:", error)
    return NextResponse.json({ error: "Could not export strategy report" }, { status: 503 })
  }
}
