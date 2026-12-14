# Cross-sectional mean reversion (validation-only)

## Idea

Rank BTC/ETH/SOL by their prior move; long the weakest and short the strongest,
equal notional per leg, rebalanced every 1–2 days. It is the mirror of the
existing cross-sectional momentum family and a test of short-horizon reversal.

## Protocol

- Same v2 / exact 1h folds, costs and gates as the other families.
- 6 variants: lookback 24/48/96 bars, rebalance 12/24 bars, topN 1.
- Validation-only: the paper runtime is single-asset and does not support
  portfolio allocation, so `runtime_supported=false` and deployment is blocked.

## Independent check (Hyperliquid, 180 days, 1h)

Gate's API was unreachable when this family was added, so a shorter independent
check was run on Hyperliquid 1h bars (30-day warm-up, 30-day train, 15-day test,
15-day step, 8 folds):

| Family | Return | Positive folds | Trades | Sharpe |
|---|---:|---:|---:|---:|
| Cross-sectional momentum | −26.13% | 0/8 | 214 | −8.484 |
| Cross-sectional mean reversion | −13.67% | 1/8 | 202 | −3.565 |

Mean reversion is less bad than momentum, but it is still negative on every
meaningful measure. This is not an edge.

## Gate validation

The 730-day 2h and 400-day 1h runs will be filled by the daily validation cron
when Gate is reachable. The candidate stays `validation-only` and cannot be
deployed regardless of the result until a portfolio runtime exists.

## Verdict

No promotion. The mirror of a losing cross-sectional momentum strategy does not
produce a positive expectancy after costs.

## Code

- `lib/strategies/backtest.ts` — `cross_sectional_mean_reversion`, ranking mode.
- `lib/strategies/curated.ts` — curated candidate.
- `scripts/test-xs-reversion-hl.ts` — independent Hyperliquid check.
