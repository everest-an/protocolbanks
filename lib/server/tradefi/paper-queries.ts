import { transaction, subject } from './follows'
import { formatUnits, parseUnits } from './calculations'

// Paper queries read the authoritative sources only: balances from the old account
// table (paper_ledger.accounts), fill details and fees from the new journal
// (paper_sim.journal), aligned by ledger_fill_id (see scripts/paper-reconciliation.sql).
// Response shapes follow docs/tradefi/API.md; arrays are never null.
// The tradefi.subject GUC is set per transaction by the trusted server from the
// verified session; client input never sets it.

async function markPriceUnits(c: import('pg').PoolClient): Promise<bigint | null> {
  const tick = await c.query('SELECT price_units FROM paper_sim.market_ticks ORDER BY id DESC LIMIT 1')
  return tick.rows[0] ? BigInt(tick.rows[0].price_units) : null
}

export async function getPaperPortfolio(owner: string) {
  return transaction(async c => {
    await subject(c, owner)
    const mark = await markPriceUnits(c)
    const rows = await c.query(
      // Aggregation spans every follow regardless of lifecycle status: balances and
      // positions are money and must stay visible after stop(keep); only new signals
      // are gated by status (execution-engine).
      "SELECT f.id, f.budget, f.released_budget, a.usdt_units, a.btc_units FROM tradefi_budget.follows f LEFT JOIN paper_ledger.accounts a ON a.id='paper:'||f.id WHERE f.owner_id=$1 ORDER BY f.id",
      [owner],
    )
    let cash = 0n
    let reserved = 0n
    let reservedActive = 0n
    let btcTotal = 0n
    const positions = []
    for (const row of rows.rows) {
      const budget = parseUnits(String(row.budget), 6)
      reserved += budget
      // Bug-A: 已释放（released_budget<>0）的 stopped follow 退出预算层；
      // netPnl 基准仍用原 budget，保持盈亏口径不变。
      if (String(row.released_budget) === '0') reservedActive += budget
      const usdt = row.usdt_units !== null ? BigInt(row.usdt_units) : 0n
      const btc = row.btc_units !== null ? BigInt(row.btc_units) : 0n
      cash += usdt
      btcTotal += btc
      if (btc > 0n) {
        positions.push({ followId: row.id, symbol: 'BTC/USDT', qty: formatUnits(btc, 8), mark: mark !== null ? formatUnits(mark, 6) : null })
      }
    }
    const fees = await c.query('SELECT coalesce(sum(sf.fee_units),0) AS fee FROM paper_sim.fills sf JOIN paper_sim.orders o ON o.id=sf.order_id JOIN paper_ledger.accounts a ON a.id=o.account_id WHERE a.owner_id=$1', [owner])
    // Two layers, per API.md: cash/equity/netPnl/positions come from the execution
    // layer (line 47 sample: cash=equity after close), while reservedCash and
    // availableCash come from the budget layer (line 41: availableCash=cash-reservedCash
    // of the budget account, budgets atomically reserved at follow creation).
    const wallet = await c.query('SELECT cash FROM tradefi_budget.accounts WHERE owner_id=$1', [owner])
    const walletCash = wallet.rows[0] ? parseUnits(String(wallet.rows[0].cash), 6) : 0n
    const equity = cash + (mark !== null ? (mark * btcTotal) / 100000000n : 0n)
    const netPnl = equity - reserved
    return {
      currency: 'USDT',
      cash: formatUnits(cash, 6),
      reservedCash: formatUnits(reservedActive, 6),
      availableCash: formatUnits(walletCash - reservedActive, 6),
      equity: formatUnits(equity, 6),
      netPnl: formatUnits(netPnl, 6),
      // All fills so far share the same trading day; the day boundary does not exist yet.
      dayPnl: formatUnits(netPnl, 6),
      positions,
      fees: formatUnits(BigInt(fees.rows[0].fee), 6),
    }
  })
}

function splitOrderId(orderId: string): { followId: string; signalId: string } {
  const parts = orderId.split(':')
  return { followId: parts[1] ?? '', signalId: parts[2] ?? '' }
}

export async function getPaperOrders(owner: string) {
  return transaction(async c => {
    await subject(c, owner)
    const rows = await c.query('SELECT o.id, o.side, o.quantity, o.filled FROM paper_sim.orders o JOIN paper_ledger.accounts a ON a.id=o.account_id WHERE a.owner_id=$1 ORDER BY o.id', [owner])
    return {
      items: rows.rows.map(r => {
        const quantity = BigInt(r.quantity)
        const filled = BigInt(r.filled)
        const ids = splitOrderId(r.id)
        return {
          id: r.id,
          signalId: ids.signalId,
          followId: ids.followId,
          side: r.side,
          qty: formatUnits(quantity, 8),
          filledQty: formatUnits(filled, 8),
          status: filled === 0n ? 'open' : filled === quantity ? 'filled' : 'partial',
        }
      }),
      nextCursor: null,
    }
  })
}

export async function getPaperFills(owner: string) {
  return transaction(async c => {
    await subject(c, owner)
    const rows = await c.query('SELECT sf.id, sf.order_id, sf.quantity, sf.price_units, sf.fee_units, pf.created_at FROM paper_sim.fills sf JOIN paper_sim.orders o ON o.id=sf.order_id JOIN paper_ledger.accounts a ON a.id=o.account_id JOIN paper_ledger.fills pf ON pf.id=sf.ledger_fill_id WHERE a.owner_id=$1 ORDER BY sf.id', [owner])
    return {
      items: rows.rows.map(r => ({
        id: String(r.id),
        orderId: r.order_id,
        qty: formatUnits(BigInt(r.quantity), 8),
        price: formatUnits(BigInt(r.price_units), 6),
        serviceFee: formatUnits(BigInt(r.fee_units), 6),
        venueFee: '0.000000',
        at: r.created_at.toISOString(),
      })),
      nextCursor: null,
    }
  })
}

export async function getPaperJournal(owner: string) {
  return transaction(async c => {
    await subject(c, owner)
    const rows = await c.query('SELECT sf.ledger_fill_id, j.asset, j.book, j.delta_units, pf.created_at FROM paper_sim.journal j JOIN paper_sim.fills sf ON sf.id=j.fill_id JOIN paper_sim.orders o ON o.id=sf.order_id JOIN paper_ledger.accounts a ON a.id=o.account_id JOIN paper_ledger.fills pf ON pf.id=sf.ledger_fill_id WHERE a.owner_id=$1 ORDER BY sf.ledger_fill_id, j.asset, j.book', [owner])
    return {
      items: rows.rows.map(r => ({
        id: `${r.ledger_fill_id}:${r.asset}:${r.book}`,
        fillId: String(r.ledger_fill_id),
        asset: r.asset,
        delta: formatUnits(BigInt(r.delta_units), r.asset === 'BTC' ? 8 : 6),
        type: r.book,
        at: r.created_at.toISOString(),
      })),
      nextCursor: null,
    }
  })
}
