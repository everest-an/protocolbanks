# Paper-forward framework (research → live review)

All candidates must be paper-only until every gate passes; **no auto-live**.

## Current watchlist

| Candidate | Stage | Notes |
|---|---|---|
| `mom-filter-rsi-0.6-trend` | research watchlist | best filtered-momentum variant; 2x cost stress still negative, OOS negative |
| `mom-filter-rsi-0.6` | research watchlist | lower turnover; OOS still negative |
| `liquidation-fade` (rare exit0 variants) | exploratory | only 7 trades; not wired to paper seat; needs event filter |
| `top_lsr_fade` / `crowd3_fade` | research watchlist | Gate-only positioning proxies; not in runtime; walk-forward negative |
| basis carry (spot+perp) | research only | costs dominate at current size |

## Required gates before live review

1. **Same-venue paper forward**: at least **30 calendar days** and at least
   **20 closed trades** on Hyperliquid (same venue as execution).
2. **Positive paper net PnL** after fees, slippage, funding.
3. **2x cost stress test positive** (fee 9bp + slippage 10bp per side, optional
   volume impact).
4. **Strict walk-forward OOS positive** and Sharpe above family gate.
5. **Max drawdown <= 15%** on the paper equity curve (marked-to-market).
6. **No single trade/regime dominates** the result; inspect trade distribution,
   long/short exposure and regime breakdown.
7. **Manual live review**: candidate moves to `screened`; operator approves a
   small live pilot; auto-live stays off.

## Daily snapshot schema

Store under `.data/paper-forward/YYYY-MM-DD.json`:

```json
{
  "date": "2026-12-19",
  "candidate": "mom-filter-rsi-0.6-trend",
  "paperReturnPct": 0.0,
  "closedTrades": 0,
  "maxDrawdownPct": 0.0,
  "feesUsd": 0.0,
  "fundingUsd": 0.0,
  "twoXCostReturnPct": 0.0,
  "notes": ""
}
```

## Data audit (2026-12-19)

`scripts/audit-strategy-data.ts` results:

- Gate cached BTC/ETH/SOL: OHLC/timestamps/funding pass; contract_stats starts
  later than candles (162/132/72 early candle hours missing stats); research
  must use the stats-aligned intersection (already done in
  `research-positioning-*`).
- Hyperliquid 30d BTC/ETH/SOL: 721 hourly bars each, timestamps, OHLC and
  funding all pass; no gaps.
