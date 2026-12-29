import { targetQuantity, tradeFee } from './calculations'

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
