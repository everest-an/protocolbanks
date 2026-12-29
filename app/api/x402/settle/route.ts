import { type NextRequest, NextResponse } from "next/server"
import { prisma, scopedTransaction } from "@/lib/prisma"
import { withAuth } from "@/lib/middleware/api-auth"
import { verifyErc20TransferOnChain } from "@/lib/x402/onchain-verify"

// Base chain ID for CDP settlement (0 fee)
const BASE_CHAIN_ID = 8453

interface SettleRequest {
  authorizationId: string
  transactionHash: string
  chainId: number
  amount: string
  token: string
  from: string
  to: string
  signature?: string
}

/**
 * POST /api/x402/settle
 * Settle a payment after on-chain transaction
 * Base chain (8453) uses CDP with 0 fees
 * Other chains use Relayer with fees
 */
export const POST = withAuth(async (request: NextRequest, callerAddress: string) => {
  try {
    const body: SettleRequest = await request.json()
    const { authorizationId, transactionHash, chainId, amount, token, from, to } = body

    if (!authorizationId || !transactionHash || !chainId || !amount || !from || !to) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
    }

    const auth = await prisma.x402Authorization.findFirst({ where: { id: authorizationId } })
    if (!auth) {
      return NextResponse.json({ error: "Authorization not found" }, { status: 404 })
    }
    if (auth.from_address.toLowerCase() !== callerAddress.toLowerCase()) {
      return NextResponse.json({ error: "Only the paying wallet can settle this authorization" }, { status: 403 })
    }
    if (
      Number(chainId) !== auth.chain_id ||
      String(token).toUpperCase() !== auth.token.toUpperCase() ||
      from.toLowerCase() !== auth.from_address.toLowerCase() ||
      to.toLowerCase() !== auth.payment_address.toLowerCase() ||
      Math.abs(Number(amount) - Number(auth.amount)) > 0.000001
    ) {
      return NextResponse.json({ error: "Settlement does not match the authorization" }, { status: 400 })
    }

    // Prove the settlement on-chain before recording it. Bind the proof to the
    // stored authorization fields, not caller-supplied body values.
    const onchain = await verifyErc20TransferOnChain({
      chainId: auth.chain_id,
      txHash: transactionHash,
      tokenSymbol: auth.token,
      from: auth.from_address,
      to: auth.payment_address,
      amount: auth.amount,
    })
    if (!onchain.ok) {
      return NextResponse.json(
        { error: `Transaction does not prove this settlement: ${onchain.reason}` },
        { status: 400 },
      )
    }

    // Check if using Base chain (CDP settlement - 0 fee)
    const isBaseChain = auth.chain_id === BASE_CHAIN_ID
    const settlementMethod = isBaseChain ? "CDP" : "RELAYER"

    // Calculate fee (0 for Base chain, 0.1% for others)
    const amountNum = Number.parseFloat(String(auth.amount))
    const fee = isBaseChain ? 0 : amountNum * 0.001

    // Replay protection + recording + authorization update are atomic.
    let settlement: { id: string } | null
    let replay = false
    try {
      settlement = await scopedTransaction(async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`x402-settle:${transactionHash.toLowerCase()}`})::bigint)::text`
        const alreadySettled = await tx.x402Settlement.findFirst({
          where: { transaction_hash: transactionHash },
          select: { id: true },
        })
        if (alreadySettled) {
          replay = true
          return null
        }
        const created = await tx.x402Settlement.create({
          data: {
            authorization_id: auth.id,
            transaction_hash: transactionHash,
            chain_id: auth.chain_id,
            amount: amountNum,
            fee,
            token: auth.token,
            from_address: auth.from_address.toLowerCase(),
            to_address: auth.payment_address.toLowerCase(),
            settlement_method: settlementMethod,
            status: "completed",
            settled_at: new Date(),
          },
          select: { id: true },
        })
        await tx.x402Authorization.update({
          where: { id: auth.id },
          data: { status: "settled" },
        })
        return created
      })
    } catch (settleError) {
      console.error("[x402] Settlement recording error:", settleError)
      return NextResponse.json({ error: "Settlement recording failed" }, { status: 500 })
    }
    if (replay || !settlement) {
      return NextResponse.json({ error: "Transaction hash already settled" }, { status: 409 })
    }

    return NextResponse.json({
      success: true,
      settlement: {
        id: settlement?.id || `settle_${Date.now()}`,
        authorizationId,
        transactionHash,
        chainId,
        amount: amountNum,
        fee,
        netAmount: amountNum - fee,
        token,
        settlementMethod,
        status: "completed",
      },
      message: isBaseChain
        ? "Settlement completed via CDP (0 fee)"
        : `Settlement completed via Relayer (fee: ${fee.toFixed(6)} ${token})`,
    })
  } catch (error: any) {
    console.error("[x402] Settle error:", error)
    return NextResponse.json({ error: "Settlement failed" }, { status: 500 })
  }
}, { component: 'x402-settle' })

/**
 * GET /api/x402/settle?authorizationId=xxx
 * Get settlement status for an authorization
 */
export const GET = withAuth(async (request: NextRequest, callerAddress: string) => {
  try {
    const { searchParams } = new URL(request.url)
    const authorizationId = searchParams.get("authorizationId")

    if (!authorizationId) {
      return NextResponse.json({ error: "authorizationId required" }, { status: 400 })
    }

    const auth = await prisma.x402Authorization.findFirst({
      where: { id: authorizationId },
      select: { from_address: true },
    })
    if (!auth || auth.from_address.toLowerCase() !== callerAddress.toLowerCase()) {
      return NextResponse.json({ error: "Settlement not found" }, { status: 404 })
    }

    const settlement = await prisma.x402Settlement.findFirst({
      where: { authorization_id: authorizationId },
    })

    if (!settlement) {
      return NextResponse.json({ error: "Settlement not found" }, { status: 404 })
    }

    return NextResponse.json({ settlement })
  } catch (error: any) {
    console.error("[x402] Get settlement error:", error)
    return NextResponse.json({ error: "Failed to retrieve settlement" }, { status: 500 })
  }
})
