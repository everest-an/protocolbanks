# Paper-only one-hand + six-agent desk prototype (2026-12-22)

Inspired by the "Grok Bot desk" architecture, implemented as a deterministic
research gate (`scripts/research-agent-desk.ts`) — **paper only, no wallet, no
live order**.

Six independent agents return PASS/SKIP with one-line evidence:

1. `DATA` — strict timestamp/gap/funding audit of Hyperliquid 1h series
2. `VALIDATION` — only `provisional` / `validated` candidates pass
3. `PAPER_FORWARD` — ≥30 days, ≥20 closed trades, positive return
4. `COST` — ≥20 trades and positive at 2x fee/slippage
5. `RISK` — ≥20 trades and max drawdown ≤15%
6. `REGIME` — walk-forward OOS positive

The hand only acts when **all six** PASS; any missing/stale/insufficient answer
is SKIP (fail-closed). Output is logged to
`.data/paper-forward/desk-decisions-YYYY-MM-DD.json`.

2026-12-22 run:
- DATA: PASS (clean 1h series)
- VALIDATION / PAPER_FORWARD / COST / RISK / REGIME: SKIP for both
  `mom-filter-rsi-0.6-trend` and `mom-filter-rsi-0.6`
- HAND: **NO_TRADE** for both

Lesson borrowed from the article: one execution hand + independent checks +
fail-closed + audit log are useful engineering patterns. The article's 152x
paper-night headline is not evidence and is not used as a strategy.
