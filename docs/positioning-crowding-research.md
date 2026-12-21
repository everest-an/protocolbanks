# Positioning crowding research: top-trader long/short + OI + funding

**Status:** exploratory / not validated. Paper-only candidate for forward testing.
Research date: 2026-12-18.

## Question

Can long/short volume and "institutional" positioning data produce a strategy
that survives costs and walk-forward testing? We tested positioning data from
Gate.io USDT perpetuals alongside 1h candles for BTC, ETH and SOL.

## Data

- Source: Gate.io API v4
  - `/futures/usdt/candlesticks` (1h OHLCV)
  - `/futures/usdt/contract_stats` (hourly)
- Period: 2026-06-29 13:00 UTC to 2026-12-17 19:00 UTC (~171 days, 4,111
  common hourly bars for BTC/ETH/SOL; Gate caps history at 180 days).
- Fields used:
  - `long_taker_size`, `short_taker_size`, `lsr_taker` — taker buy/sell volume
    imbalance (long/short flow)
  - `top_lsr_size`, `top_long_size`, `top_short_size` — top-trader long/short
    size ratio (large-account / institutional proxy)
  - `lsr_account`, `top_lsr_account` — retail / top-trader account ratios
  - `open_interest_usd` — open interest
  - `last_funding_rate` — funding (8h interval, converted to hourly = /8)
  - `long_liq_usd`, `short_liq_usd` — liquidation volumes

Reproduce:

```bash
node scripts/research-positioning-fetch.mjs
node scripts/research-positioning-crowding.mjs
```

The fetch script caches JSON under `.data/positioning-research/` (ignored by git).

## What the data says

Rank IC (Spearman, mean across BTC/ETH/SOL) against forward returns:

| Feature | 1h | 4h | 12h | 24h | 48h |
|---|---:|---:|---:|---:|---:|
| `top_z` (z-score of log top-trader size ratio, 7d) | -0.021 | -0.032 | -0.057 | -0.101 | **-0.132** |
| `div_level_z` (`top_z - retail_z`) | -0.019 | -0.028 | -0.054 | -0.101 | **-0.133** |
| `composite_crowding` (`0.4 top_z + 0.3 funding_z + 0.3 oi_change_z_24`) | -0.012 | -0.026 | -0.047 | -0.092 | **-0.154** |
| `retail_z` (retail account long/short ratio z) | 0.015 | 0.022 | 0.050 | 0.096 | **0.127** |
| `funding_z` | -0.003 | -0.028 | -0.041 | -0.059 | -0.067 |
| `taker_z_4` (taker long/short flow, 4h smooth) | -0.004 | -0.012 | 0.001 | -0.006 | -0.006 |
| `liq_net_z` (net long liquidation / OI) | 0.020 | 0.032 | 0.038 | 0.040 | 0.092 |

The sign is consistent across BTC, ETH and SOL at 24–48h. The interpretation:
when large/top traders are heavily long relative to their own recent
positioning, funding is elevated, and open interest is rising, forward returns
tend to be negative — and the opposite when they are heavily short. Taker
volume imbalance alone has almost no predictive IC; it adds little.

## Candidate: "Crowding Fade"

Dollar-neutral-ish, equal-weight BTC/ETH/SOL, daily rebalance, costs of 0.045%
fee + 0.05% slippage per side, funding charged hourly (`last_funding_rate / 8`).

Score at each daily rebalance:

```
crowd3 = 0.55 * z(log(top_lsr_size), 336h)
       + 0.25 * z(funding, 336h)
       + 0.20 * z(log(OI_t / OI_{t-24}), 336h)
```

Position per coin: short when `crowd3 >= 0.5`, long when `crowd3 <= -0.5`,
otherwise flat. The `crowd4` variant adds retail divergence and uses a higher
entry threshold (1.2):

```
crowd4 = 0.45 * top_z_336 - 0.20 * retail_z_336 + 0.20 * funding_z_336
       + 0.15 * oi_change_z_72_336
```

### Results (full 164-day post-warmup sample)

Equal-weight BTC/ETH/SOL buy & hold over the same period: **-21.2%**, max DD
**53.9%**.

| Variant | Return | Sharpe (ann.) | Max DD | Side-turns | Avg net exposure | Positive 15d test windows |
|---|---:|---:|---:|---:|---:|---:|
| `crowd3_336_e0.5` | **+25.1%** | 1.90 | 15.8% | 280 | +0.04 | 6/8 |
| `crowd4_336_e1.2` | **+13.9%** | 2.12 | 7.8% | 103 | +0.02 | 6/8 |
| `crowd4_168_e0.8` | +22.8% | 1.96 | 19.4% | 235 | +0.01 | 6/8 |
| `crowd3_168_e0.8` | +21.2% | 2.03 | 14.4% | 226 | -0.00 | 5/8 |

Daily-rebalance offset robustness (offset 0..23h):

- `crowd3_336_e0.5`: **24/24 offsets positive**, mean +14.8% (min +0.4%, max +41.1%).
- `crowd4_336_e1.2`: 20/24 offsets positive, mean +9.3% (min -4.8%, max +23.9%).
- `top_168_s24_e0.5`: 22/24 positive.

Monthly returns:

- `crowd3_336_e0.5`: Jul +7.60%, Aug -8.58%, Sep +4.60%, Oct +2.50%, Nov +8.69%, Dec +9.17%.
- `crowd4_336_e1.2`: Jul +2.41%, Aug -6.24%, Sep +6.01%, Oct -0.62%, Nov +3.18%, Dec +9.10%.

## Caveats

- Only ~6 months of data (Gate API limit). Not enough for a 2-year validation.
- Many variants were screened; results are in-sample to the family search and
  can be overfit. `crowd3_336_e0.5` was selected after seeing the results, not
  pre-registered.
- August 2026 was negative for all leading variants; the edge is regime-sensitive.
- Paper fills assume close-to-close, 1h data, no order-book impact or latency.
- The hourly top-trader ratio is a Gate-specific proxy for institutional
  positioning, not actual institutional holdings or 13F/ETF flow data.
- Not wired into the strategy runtime; no paper seat yet.

## Suggested next step

Add a data adapter for Gate `contract_stats` + a paper-only `positioning_fade`
strategy/seat, then run at least 7–30 days of live paper forward testing before
considering the promotion gate. Keep auto-live off.

## Follow-up

See [positioning signals walk-forward](positioning-signals-walkforward.md) for
the simulated comparison against momentum / mean-reversion / taker-flow /
top-LSR signals and the strict walk-forward watchlist verdict.
