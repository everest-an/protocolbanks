# Trader Watch

Public-address research for Hyperliquid traders. It is **not copy trading** and
does not place orders.

## What it does

`GET /api/strategies/traders` profiles the seeded addresses (or one `?address=`):

- `clearinghouseState`: current equity and open positions.
- `portfolio`: 30-day PnL and volume.
- `userFills`: up to 2,000 recent fills.

It derives:

- fills/day, average fill interval, sampled days;
- unique coins, open long/short count, win rate, realized sample PnL;
- largest position, account value, 30-day PnL/volume;
- a style label with low/medium/high confidence;
- 4 observations and one candidate hypothesis.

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

- `lib/strategies/trader-watch.ts` — fetch, cache (5 min), metrics, classifier.
- `app/api/strategies/traders/route.ts` — authenticated read endpoint.
- `components/trader-watch.tsx` — Strategy Lab card.
