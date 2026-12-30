import { targetQuantity, tradeFee } from './calculations'

// 预算亏损阈值（R3）：floor((budget−equity)×10000/budget) ≥ lossLimitBps 即触发。
// equity ≥ budget 或 budget ≤ 0 恒不触发；整数最小单位，无浮点。
export function lossLimitHit(budgetUnits: bigint, equityUnits: bigint, lossLimitBps: number): boolean {
  if (budgetUnits <= 0n) return false
  if (equityUnits >= budgetUnits) return false
  return ((budgetUnits - equityUnits) * 10000n) / budgetUnits >= BigInt(lossLimitBps)
}

type Input = { equity: bigint; targetBps: number; price: bigint; position: bigint; pendingNet: bigint; available: bigint; maxOrder: bigint; maxPosition: bigint; feeBps: number; lossLimitReached: boolean; paused: boolean; slippageBps: number; maxSlippageBps: number }
type Result = { side: 'buy' | 'sell'; quantity: bigint } | { side: 'skip'; reason: string }

export function orderDelta(input: Input): Result {
  const { equity, targetBps, price, position, pendingNet, available, maxOrder, maxPosition, feeBps, lossLimitReached, paused, slippageBps, maxSlippageBps } = input
  if (position < 0n || available < 0n || maxOrder < 0n || maxPosition < 0n || position + pendingNet < 0n || !Number.isInteger(slippageBps) || slippageBps < 0 || !Number.isInteger(maxSlippageBps) || maxSlippageBps < 0) throw new Error('Invalid risk inputs')
  const target = targetQuantity(equity, targetBps, price)
  const delta = target - position - pendingNet
  if (delta === 0n) return { side: 'skip', reason: 'at_target' }
  if (slippageBps > maxSlippageBps) return { side: 'skip', reason: 'slippage' }
  if (delta < 0n) {
    if (pendingNet > 0n) return { side: 'skip', reason: 'pending_order' }
    const sellable = position + (pendingNet < 0n ? pendingNet : 0n)
    if (sellable <= 0n) return { side: 'skip', reason: 'pending_order' }
    return { side: 'sell', quantity: -delta < sellable ? -delta : sellable }
  }
  if (pendingNet < 0n) return { side: 'skip', reason: 'pending_order' }
  if (paused) return { side: 'skip', reason: 'paused' }
  if (lossLimitReached) return { side: 'skip', reason: 'loss_limit' }
  const scale = 100000000n
  const orderNotional = (delta * price + scale - 1n) / scale
  const positionNotional = (target * price + scale - 1n) / scale
  if (orderNotional > maxOrder) return { side: 'skip', reason: 'max_order' }
  if (positionNotional > maxPosition) return { side: 'skip', reason: 'max_position' }
  if (orderNotional + tradeFee(price, delta, feeBps) > available) return { side: 'skip', reason: 'insufficient_budget' }
  return { side: 'buy', quantity: delta }
}
