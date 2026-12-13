# Trader Watch

Public-address research for Hyperliquid traders. It is **not copy trading** and
does not place orders.

## What it does

`GET /api/strategies/traders` profiles the seeded addresses (or one `?address=`):

- `clearinghouseState`: current equity and open positions.
- `portfolio`: 30-day PnL and volume.
- `userFills`: up to 2,000 recent fills.

It derives:

- fills/day, average fill interval, average hold, sampled days;
- unique coins, open long/short count, two-sided open ratio, win rate, realized sample PnL;
- PnL concentration, top coin, largest position, account value, 30-day PnL/volume;
- a style label with low/medium/high confidence;
- 5 observations and one candidate hypothesis.

The classifier now distinguishes high-frequency market-making-like activity
from high-frequency directional/scalp, high-turnover multi-position books,
multi-position portfolios and directional position traders. A 2,000-fill cap
forces low confidence.

`POST /api/strategies/traders` saves a pasted address (`{ address, label?, note? }`).
The daily `strategy-trader-watch` cron at **05:15 UTC** writes one
`trader_snapshots` row per active address; the card shows the latest history.

### Hypothesis → DSL → v2

The profile maps supported styles to one single-asset family and a lookback
derived from average hold time:

| Style | Family |
|---|---|
| market-making-like / short-horizon reversal | mean reversion |
| high-frequency directional/scalp | momentum |
| directional position trader | breakout |
| multi-position / high-turnover multi-position | cross-sectional momentum (validation-only; runtime not wired) |
| inactive / mixed | not supported |

`POST /api/strategies/traders/hypothesis` builds that variant, runs the 2-year
Gate 2h walk-forward (15 folds, bootstrap ×4 families), creates a
`strategy_candidates` row with `source_type = trader`, stores the fold and
summary evaluations, and marks it provisional/failed. It never places an order.

The Strategy Lab renders this as **Trader Watch**, with an Explorer link and a
paste-any-address box.

## Seeded addresses

These are examples from public leaderboard snapshots, not endorsements:

- `0x7fdaf…517d1` — BobbyBigSize
- `0xf517…c032` — vault leader, very high volume
- `0x94da…c449` — Big Brother Capital, recent drawdown
- `0xf5d8…ad53` — high-volume account
- `0x0242…ffa1` — high-ROI small account
- `0x5b5d…c060` / `0xb83d…6e36` — former top PnL, now empty

The last two are deliberately included to show that leaderboard PnL without
current equity is not a follow signal.

## Hard limits

Fills are outcomes, not intent. The same fills can be produced by many
indicators, parameters, timeframes, order-book reads, or a hedge on another
venue. Trader Watch can infer **style and hypotheses**, not the original
strategy. Confidence is capped at medium/low for this reason.

Other limitations:

- `userFills` returns at most 2,000 fills; activity is a recent sample.
- Holding time is approximated by pairing recent opens/closes; it is not a full
  position ledger.
- `trader_snapshots` has no backfill: history starts on the first 05:15 run.
- No order-book, latency, deposits/withdrawals, or cross-venue context.
- A vault leader may trade pooled money with different constraints.
- Hyperliquid has no public leaderboard API; addresses must come from the app,
  third-party trackers, or manual submission.
- Do not attempt to deanonymize addresses or scrape private information.

## Safety / ethics

- Public on-chain data only.
- No auto-copy, no fund routing.
- A hypothesis must go through the tournament and v2 walk-forward before paper.
- No guarantee of replication; past fills are not future returns.

## Code

- `lib/strategies/trader-watch.ts` — fetch, cache (5 min), metrics, classifier,
  tracked addresses, snapshots and history.
- `app/api/strategies/traders/route.ts` — authenticated read/add endpoint.
- `app/api/cron/strategy-trader-watch/route.ts` — daily snapshot at 05:15 UTC.
- `components/trader-watch.tsx` — Strategy Lab card.
- `scripts/050_trader_watch.sql` — `tracked_traders`, `trader_snapshots`.
