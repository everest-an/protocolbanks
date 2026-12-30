export type OrderStatus = 'pending' | 'open' | 'partial' | 'filled' | 'cancelled' | 'rejected' | 'unknown'
type Order = { quantity: bigint; filled: bigint; status: OrderStatus }

export function applyFill(order: Order, quantity: bigint): Order {
  if (order.quantity <= 0n || order.filled < 0n || order.filled > order.quantity || quantity <= 0n || order.filled + quantity > order.quantity || order.status === 'filled' || order.status === 'rejected') throw new Error('Invalid fill')
  const filled = order.filled + quantity
  return { ...order, filled, status: filled === order.quantity ? 'filled' : order.status === 'cancelled' || order.status === 'unknown' ? order.status : 'partial' }
}

export function transitionOrder(from: OrderStatus, to: OrderStatus): OrderStatus {
  const transitions: Record<OrderStatus, OrderStatus[]> = {
    pending: ['open', 'rejected', 'unknown', 'cancelled'],
    open: ['cancelled', 'unknown'],
    partial: ['cancelled', 'unknown'],
    unknown: ['open', 'partial', 'cancelled', 'rejected'],
    filled: [],
    cancelled: [],
    rejected: [],
  }
  if (!transitions[from].includes(to)) throw new Error('Invalid order transition')
  return to
}
