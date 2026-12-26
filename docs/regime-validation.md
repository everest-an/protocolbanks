# Regime-aware validation

The all-weather gate rejects strategies that only work in one market regime.
This layer labels each walk-forward **test window** and reports conditional
performance, so a regime-specific edge can be distinguished from no edge at all.

## Labels

Each test window gets three labels:

| Dimension | Labels | Default rule |
|---|---|---|
| Trend | `trend_up`, `trend_down`, `chop` | BTC window return ≥ +5%, ≤ −5%, otherwise |
| Volatility | `high_vol`, `low_vol` | annualized BTC bar vol ≥ 45% |
| Dispersion | `high_dispersion`, `low_dispersion` | cross-coin return stdev ≥ 5% |

Thresholds are manual (`strategy_regime_config`), not fitted per strategy. The
defaults sit near the middle of the observed fold distribution (2h: vol median
41%, dispersion median 4.3%; 1h: vol median 40%, dispersion median 4.7%) so the
buckets split roughly in half. They were chosen to make the matrix legible, not
to maximize any strategy's return.

Funding is **not** a dimension yet. Free funding history is too short for a
730-day matrix (Gate keeps 180 days; Hyperliquid's free history is about 20
days), and filling it with zero would produce a fake `positive_funding` bucket.
Funding/basis needs an archived or paid source before it can be labeled.

## Matrix

The v2/1h validation stores, per candidate:

```json
"regimes": {
  "trend:trend_up": { "folds": 4, "avgReturnPct": 3.1, "winRate": 75 },
  "trend:chop": { "folds": 6, "avgReturnPct": -1.2, "winRate": 33.3 }
}
```

Strategy Lab renders a strategy × regime table for 2h and 1h, plus a **Best**
column (the highest average cell). A positive cell is evidence for a conditional
edge, not proof: folds are few, the Best column is selected after the fact, and
regime labels are computed from the same window (no lag). Treat a positive
bucket as a new hypothesis to test with a lagged filter and fresh walk-forward.

## Manual adjustment

- `GET /api/strategies/regime-config`
- `PUT /api/strategies/regime-config`
- Global row `strategy_regime_config`; changes apply to the **next** validation
  run, not to past results.

## AI adjustment

- `POST /api/strategies/regime-config/ai`
- Sends the current thresholds and the conditional matrix (numbers only) to
  DeepSeek/OpenRouter.
- Returns a threshold suggestion + rationale; it is **not applied**.
- The operator must review, save, and re-run validation. An AI suggestion is a
  hypothesis, not validation.

## Lagged labels (no lookahead)

`classifyWindowLagged(market, start, end, config, interval)` labels a window from
the 30 days ending `lagBars` (default 1) **before** `start` — only data that was
available at decision time. It returns `null` when the label window has less
than 50% of its bars.

The v2 walk-forward stores this lagged matrix as `regimesLagged` (and per fold
`regimeLagged`) next to the descriptive contemporaneous `regimes`. Use the
lagged matrix — not the contemporaneous one — when testing a regime filter, and
walk-forward the filter itself on fresh folds.

## Limits

- Test folds are 30 days; some regime buckets have only 1–3 folds.
- The contemporaneous `regimes` is descriptive only; the lagged `regimesLagged`
  removes lookahead but still needs a walk-forward-tested filter before any
  live use.
- The matrix does not promote a candidate; the normal gates and paper forward
  still apply.
- No LLM keys → the AI endpoint returns 503; manual thresholds still work.

## Code

- `lib/strategies/regimes.ts` — labels, aggregation, config.
- `lib/strategies/regime-ai.ts` — numeric-only LLM suggestion.
- `components/regime-panel.tsx` — matrix and threshold dialog.
- `app/api/strategies/regime-config/*` — read/write/AI.
- `scripts/052_regime_validation.sql`.
- `scripts/regime-diagnostics.ts` — prints raw trend/vol/dispersion per fold to
  calibrate thresholds; no outcomes, no DB writes.
