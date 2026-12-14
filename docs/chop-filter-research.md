# Lagged chop filter (research)

The regime matrix showed one consistent positive cell: mean reversion in a
range-bound (`chop`) window, +1.54%/fold on 2h and +0.67%/fold on 1h. That label
is computed from the **same** 30-day window, so it cannot be traded directly.
This experiment tests the lagged version.

## Filter

- At each closed bar, compute the coin's trailing **30-day** return.
- Allow new mean-reversion entries only when `|return| < 5%`.
- Exit an open position when the trailing return leaves the band.
- The filter uses only history before the signal bar; the signal still fills on
  the next bar open.

## Protocol

The same walk-forward splits as v2 / exact 1h. Both the baseline and filtered
sets get a 30-day warm-up prefix so they can trade from the first measured bar;
the warm-up is not traded or measured (`BacktestOptions.warmupBars`).

Three sets are compared:

1. **baseline** — the existing 9 mean-reversion variants.
2. **chop-filter** — the same 9 variants with the filter.
3. **combined** — the trainer may choose either set in each fold.

## Results (Gate, cross-venue)

| Set | 2h return | 2h folds + | 2h trades | 2h Sharpe | 1h return | 1h folds + | 1h trades | 1h Sharpe |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| baseline | −34.47% | 6/15 | 443 | −1.343 | −18.01% | 3/9 | 328 | −1.407 |
| chop-filter | −6.58% | 4/15 | 139 | −1.171 | −6.53% | 2/9 | 74 | −2.328 |
| combined | −31.81% | 3/15 | 229 | −1.465 | −12.14% | 3/9 | 176 | −1.429 |

The filter cuts losses and drawdown substantially (2h max drawdown 35.6% → 8.9%),
but it does **not** produce positive expectancy, and its Sharpe remains negative.
The combined trainer often prefers unfiltered variants, so it does not fix the
problem either.

## Verdict

The descriptive `chop` cell was not a deployable edge. The filter mostly trades
less, which reduces the loss but not the sign. Keep it research-only:

- It is **not** in the production variant grid.
- It is **not** implemented in the paper runtime (which fetches only 5 days of
  candles and ignores `regimeFilter`).
- No promotion, no paper deployment.

## Code

- `lib/strategies/backtest.ts` — `regimeFilter`, `chopFilterAllows`, warm-up option.
- `scripts/test-chop-filter.ts` — baseline / filtered / combined comparison.
- `lib/__tests__/strategy-chop-filter.test.ts` — filter and warm-up tests.
