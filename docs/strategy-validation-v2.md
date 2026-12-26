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
| Locked holdout | **last 180 days** (days 550–730) — never used for variant selection or fold scoring |
| Research window | first 550 days (walk-forward below) |
| Warm-up | 180 days |
| Train window | 90 days |
| Test window | 30 days |
| Step | 30 days |
| Folds | ~9 (180 → 540 days of the research window) |
| Variants | 51 price-only variants: 18 momentum, 9 mean reversion, 9 trend, 3 breakout, 6 cross-sectional momentum, 6 cross-sectional mean reversion |
| Lookbacks | scaled from hours to 2h bars (÷2), preserving the time horizon |
| Excluded | funding carry (price-only v2; it needs 24 months of funding) |
| Selection | best train score in each fold only |
| Test | the selected variant on the next 30 days |
| Costs | 0.045% fee + 0.05% slippage per side |
| Aggregate | compounded fold returns, max drawdown, fold Sharpe (annualized ×√12) |
| Multiple testing | global trial registry count (≥ in-run variants) × bootstrap p (Bonferroni) **and** Deflated Sharpe Ratio ≥ 0.9 |

## Added family (post-freeze)

**Cross-sectional mean reversion** was added after the first regime matrix. It
ranks BTC/ETH/SOL by the prior move, longs the weakest and shorts the strongest,
and rebalances every 1–2 days. It uses the same folds, costs and gates; no gate
was changed after seeing its result. Both cross-sectional families are now
wired into the runtime: `lib/trading/cross-sectional-runtime.ts` ranks the
coins, and `TradingAgent` closes the old legs and opens the new long-top /
short-bottom pair(s) on the rebalance clock (TP / SL / daily kill unchanged).
See [cross-sectional mean reversion](cross-sectional-mean-reversion.md).

## Gates

A family is **validated** only when all are true:

- compounded OOS return > 0
- fold Sharpe > 0.5
- max drawdown ≤ 15%
- at least 50% of test folds positive
- at least 20 test trades
- **adjusted** bootstrap p < 0.1 (Bonferroni × the trial factor: the larger of
  the in-run variants and the global trial registry count for the family)
- Deflated Sharpe Ratio ≥ 0.9 (Bailey & López de Prado, 2014; per-fold Sharpe,
  skewness and kurtosis of the fold returns, deflated by the same trial factor)
- Probability of Backtest Overfitting (CSCV) ≤ 0.5 on the variant × fold
  out-of-sample return matrix (each fold's test window is scored for every
  variant; null = fail-closed)

If all gates pass, the candidate is **provisional** (4h proxy evidence).
Otherwise it is **failed** and returns to `discovered` (not deployable).
A cross-venue 2h proxy can never produce `validated`; that requires same-venue
paper forward testing plus the remaining gates.

## Trial registry & multiple-testing statistics

Every variant evaluated on a dataset is recorded in `strategy_trials`
(`scripts/056_strategy_trials.sql`, `model StrategyTrial`):

- fingerprint = sha256(protocol | family | variant label | sorted params | dataset | window)
  — re-running the same variant upserts nothing (`createMany skipDuplicates`);
- the registry count is global per `(protocol, family)`, so trials from earlier
  runs and research sweeps raise the correction factor instead of being forgotten;
- registry writes are best-effort: if the DB is unavailable the run falls back
  to the in-run variant count and still records `trialFactor` in the summary.

Pure statistics live in `lib/strategies/stats.ts` (`deflatedSharpeRatio`,
`probabilityOfBacktestOverfitting` CSCV, `bonferroniP`). Both validation
runners store `nominalP`, `adjustedP`, `trialFactor`, `deflatedSharpe` and `pbo`
in `validation_summary` and the `wf_summary` evaluation row. The `passed` gate uses
`adjustedP` (not the raw nominal p-value), `deflatedSharpe >= 0.9` and
`pbo <= 0.5`. The 2h runner also stores the lagged regime matrix
(`regimesLagged` / per fold `regimeLagged`) — see
[regime-aware validation](regime-validation.md).

## Locked holdout (180 days)

`lib/strategies/holdout.ts` reserves the last `HOLDOUT_DAYS = 180` days of the
730-day window. Walk-forward selection and regime scoring only see the first
550 days (`RESEARCH_DAYS`), so the holdout is never inspected while tuning.
After a candidate passes validation, `evaluateHoldout({ family, params, market })`
runs one final backtest on the holdout slice with the same gates (positive
return, Sharpe > 0.5, max drawdown ≤ 15%, ≥ 20 trades). The holdout is a
confirmation step, never a selection input.

**One-shot check + audit log.** `POST /api/strategies/holdout` (admin wallet,
`STRATEGY_VALIDATION_ENABLED !== "false"`) with `{ candidateId, family?, params? }`
calls `runLockedHoldoutCheck`:

- resolves `family` / `params` from the candidate's competition seat or its
  latest passing `full` evaluation when not supplied;
- refuses with **409** if a `strategy_evaluations` row with
  `window_label = "holdout"` already exists for the candidate — the holdout
  cannot be re-rolled until it passes;
- appends the audit row (`window_label = "holdout"`, run_id, window, metrics,
  passed) and merges the result into `candidate.validation_summary.holdout`.

A `null` evaluation (market cannot be split) answers 503 and records nothing.

## Exact 1h check (400 days)

Gate's 10,000-point limit allows ~416 days at 1h. A second validation runs the
deployed 1h horizon exactly (no lookback scaling):

| Item | Value |
|---|---|
| Data | 400 days, Gate USDT-perp 1h |
| Warm-up | 60 days |
| Train / test / step | 60 / 30 / 30 days |
| Folds | ~9 |
| Variants | 45 price-only |
| Gate | same as v2: adjusted p (Bonferroni × trial registry count, ≥ 45) < 0.1 and Deflated Sharpe ≥ 0.9 |
| Status | at most provisional; never upgrades a 2h failure |

The result is stored under `validation_summary.exact1h`; the UI shows a
`1h failed/provisional` badge. `POST /api/strategies/validation-1h` runs it;
`GET /api/cron/strategy-validation-1h` runs daily at 04:50 UTC.

## Status semantics

| Status | Meaning | Allowed |
|---|---|---|
| unvalidated | no v2 run | catalog only |
| provisional | positive walk-forward, significant after multiple-testing correction (adjusted p < 0.1, DSR ≥ 0.9) | paper only |
| validated | exact 1h forward testing passed (not producible by the 4h proxy) | paper; future live gate |
| failed | v2 did not pass | not deployable |

Paper deployment requires `provisional` or `validated`. Live is still disabled.

## Endpoints

- `POST /api/strategies/validation-v2` — run the walk-forward (authenticated).
- `GET /api/strategies/validation-v2` — current summaries.
- `GET /api/cron/strategy-validation-v2` — daily 04:45 UTC.

## Regime matrix

Each test window is also labeled by trend, volatility, funding and dispersion;
the stored `regimes` matrix reports conditional OOS return and win rate. It is
descriptive only and does not change the gate or promote a candidate. See
[regime-aware validation](regime-validation.md) for thresholds and limits.

## Remaining limitations

- Cross-venue proxy: Gate.io USDT perps, not Hyperliquid execution. 2h bars,
  scaled lookbacks; venue/resolution differences remain. Gate's 10,000-point
  history allows 833 days at 2h, but only 416 days at 1h.
- Price-only: funding carry needs a longer funding history and is excluded.
- Three coins.
- 9 monthly folds (after the 180-day holdout) is a short history; 2+ years of
  data is the minimum, not a guarantee.
- Fixed cost/slippage, no order-book or latency model.
- The registry counts distinct fingerprints; it still cannot observe research
  trials that never reached the code.
- Capacity is a linear-impact estimate (`docs/capacity-curve.md`); no
  order-book depth or cross-sectional USD sizing yet.
- Paper forward test and shadow remain mandatory before any live promotion.
