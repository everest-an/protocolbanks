# Pairs and lead-lag research

Two relative-value ideas were tested on Hyperliquid 1h bars (180 days, BTC/ETH/SOL). Gate was unreachable during the test, so this is an independent venue check, not the frozen Gate v2 result.

## Pairs mean reversion

Log spread `log(A) - log(B)`, rolling z-score, entry at |z| ≥ 1.0/1.5/2.0,
exit at |z| ≤ 0.3. Equal notional legs, 0.045% fee + 0.05% slippage per leg per
side. Walk-forward: 30-day warm-up, 30-day train, 15-day test, 15-day step
(8 folds); the best variant on train is used on test.

| Pair | OOS return | Positive folds | Trades | Max drawdown | Sharpe |
|---|---:|---:|---:|---:|---:|
| BTC-ETH | −17.22% | 0/8 | 62 | 17.22% | −6.94 |
| BTC-SOL | −9.98% | 2/8 | 41 | 9.98% | −3.86 |
| ETH-SOL | −2.79% | 4/8 | 32 | 7.33% | −0.584 |

ETH-SOL is the least bad, but still negative and below the Sharpe gate. No pair
is deployable.

## Lead-lag

BTC trailing return (lag 1/2/4/8/12/24h) vs ETH/SOL forward return (1h/4h).
Pearson IC and a sign(BTC) follower strategy:

- IC is between −0.033 and +0.037 across the grid.
- Hit rate is 46–50%, i.e. no directional advantage.
- Average signed forward return is within ±4.1 bps per bar, before costs.
- Overlapping 4h windows overstate significance; 1h ICs are essentially zero.

No actionable lead-lag relationship survives costs.

## Verdict

- Pairs and lead-lag are **negative**; neither is added to the production grid.
- This closes the generic 3-coin technical/relative-value search on available
  price data. More parameter tuning is not justified.
- The next step should be a new data source (funding/basis, order book, events)
  or infrastructure, not another variant of the same bars.
- No promotion, paper deployment, or live change.

## Code

- `scripts/test-pairs-hl.ts`
- `scripts/test-leadlag-hl.ts`
