import { NextResponse, type NextRequest } from "next/server"
import { verifyCronAuth } from "@/lib/cron-auth"
import { getHyperliquidNetworkConfig } from "@/lib/trading/network"
import { pool } from "@/lib/server/tradefi/follows"
import { parseHyperliquidPriceUnits } from "@/lib/server/tradefi/market-price"

export const dynamic = "force-dynamic"
export const maxDuration = 30

const COIN = "BTC"

async function fetchMidPrice(coin: string): Promise<{ priceUnits: bigint; raw: string }> {
  const infoUrl = process.env.TRADEFI_HL_FEED_URL || getHyperliquidNetworkConfig().infoUrl
  const response = await fetch(infoUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "metaAndAssetCtxs" }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!response.ok) throw new Error(`HL info ${response.status}`)
  const [meta, ctxs] = (await response.json()) as [
    { universe: Array<{ name: string }> },
    Array<Record<string, string>>,
  ]
  const index = meta.universe.findIndex((asset) => asset.name === coin)
  if (index < 0) throw new Error(`coin ${coin} not found`)
  const raw = ctxs[index]?.midPx ?? ctxs[index]?.markPx
  if (!raw) throw new Error(`no midPx/markPx for ${coin}`)
  return { priceUnits: parseHyperliquidPriceUnits(raw), raw }
}

async function recordFeedStatus(
  state: "live" | "degraded",
  error: string | null,
  observed: Date | null,
) {
  await pool().query(
    `INSERT INTO paper_sim.feed_status(id,state,source,coins,last_ok_at,last_error,consecutive_failures,updated_at)
     VALUES (true,$1,'hl_mainnet',$2,$3,$4,$5,now())
     ON CONFLICT (id) DO UPDATE SET state=$1, coins=$2,
       last_ok_at=COALESCE($3, paper_sim.feed_status.last_ok_at),
       last_error=$4,
       consecutive_failures=CASE WHEN $1='live' THEN 0 ELSE paper_sim.feed_status.consecutive_failures+1 END,
       updated_at=now()`,
    [state, [COIN], observed, error ? error.slice(0, 300) : null, state === "live" ? 0 : 1],
  )
}

export async function GET(request: NextRequest) {
  const authError = verifyCronAuth(request)
  if (authError) return authError
  const observed = new Date()
  try {
    const { priceUnits } = await fetchMidPrice(COIN)
    const quoteId = `hl:${COIN}:${observed.getTime()}`
    const client = await pool().connect()
    try {
      await client.query("BEGIN")
      await client.query("INSERT INTO paper_sim.market_ticks(price_units, observed_at) VALUES ($1,$2)", [
        priceUnits.toString(),
        observed,
      ])
      await client.query(
        "INSERT INTO paper_sim.quotes(id,price_units,source,observed_at) VALUES ($1,$2,'hl_mainnet',$3) ON CONFLICT (id) DO NOTHING",
        [quoteId, priceUnits.toString(), observed],
      )
      await client.query("COMMIT")
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {})
      throw error
    } finally {
      client.release()
    }
    await recordFeedStatus("live", null, observed).catch(() => {})
    return NextResponse.json({
      ok: true,
      coin: COIN,
      quoteId,
      observedAt: observed.toISOString(),
      priceUnits: priceUnits.toString(),
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    await recordFeedStatus("degraded", message, null).catch(() => {})
    console.error("[cron/tradefi-market-tick]", message)
    return NextResponse.json({ ok: false, error: "MARKET_TICK_FAILED" }, { status: 503 })
  }
}
