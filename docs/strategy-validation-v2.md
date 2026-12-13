# Strategy validation v2 (walk-forward)

The first tournament was a **90-day screen**, not a validation. It evaluated 29
variants on the same period, changed the gate after seeing the result, and let
the last 30 days serve as "out-of-sample" after it had already been inspected.
That is why the surviving mean-reversion variant is marked **provisional**, not
validated.

## Frozen protocol

Written before the v2 run:

| Item | Value |
|---|---|
| Data | 730 days of BTC / ETH / SOL **2h** USDT perpetual candles from Gate.io (cross-venue proxy) |
| Warm-up | 180 days |
| Train window | 90 days |
| Test window | 30 days |
| Step | 30 days |
| Folds | ~15 (180 → 720 days) |
| Variants | 45 price-only variants: 18 momentum, 9 mean reversion, 9 trend, 3 breakout, 6 cross-sectional |
| Lookbacks | scaled from hours to 2h bars (÷2), preserving the time horizon |
| Excluded | funding carry (price-only v2; it needs 24 months of funding) |
| Selection | best train score in each fold only |
| Test | the selected variant on the next 30 days |
| Costs | 0.045% fee + 0.05% slippage per side |
| Aggregate | compounded fold returns, max drawdown, fold Sharpe (annualized ×√12) |
| Multiple testing | deterministic bootstrap p-value × 45 variants (Bonferroni) |

## Gates

A family is **validated** only when all are true:

- compounded OOS return > 0
- fold Sharpe > 0.5
- max drawdown ≤ 15%
- at least 50% of test folds positive
- at least 20 test trades
- bootstrap p < 0.1

If all gates pass, the candidate is **provisional** (4h proxy evidence).
Otherwise it is **failed** and returns to `discovered` (not deployable).
A cross-venue 2h proxy can never produce `validated`; that requires same-venue
paper forward testing plus the remaining gates.

## Status semantics

| Status | Meaning | Allowed |
|---|---|---|
| unvalidated | no v2 run | catalog only |
| provisional | positive walk-forward, not multiple-testing significant | paper only |
| validated | exact 1h forward testing passed (not producible by the 4h proxy) | paper; future live gate |
| failed | v2 did not pass | not deployable |

Paper deployment requires `provisional` or `validated`. Live is still disabled.

## Endpoints

- `POST /api/strategies/validation-v2` — run the walk-forward (authenticated).
- `GET /api/strategies/validation-v2` — current summaries.
- `GET /api/cron/strategy-validation-v2` — daily 04:45 UTC.

## Remaining limitations

- Cross-venue proxy: Gate.io USDT perps, not Hyperliquid execution. 2h bars,
  scaled lookbacks; venue/resolution differences remain. Gate's 10,000-point
  history allows 833 days at 2h, but only 416 days at 1h.
- Price-only: funding carry needs a longer funding history and is excluded.
- Three coins.
- 15 monthly folds is still a short history; 2+ years of data is the minimum,
  not a guarantee.
- Fixed cost/slippage, no order-book or latency model.
- Bonferroni is conservative but does not model the full selection process.
- Paper forward test and shadow remain mandatory before any live promotion.
