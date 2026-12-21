# Indicator engine + proper walk-forward (2026-12-19)

## What changed

Added technical indicators to the strategy engine:

- `lib/trading/indicators.ts`: `emaSeries`, `rsiSeries`, `macdSeries`,
  `atrSeries`, `volumeZSeries` (aligned arrays, NaN warmup).
- `lib/strategies/backtest.ts`: new `indicator` family with:
  - `rsi_reversion` (RSI oversold/overbought + midline exit)
  - `macd_trend` (MACD/signal/zero-line trend)
  - `ema_trend` (fast/slow EMA spread)
  - `rsi_macd_combo` (RSI extreme confirmed by MACD direction)
  - optional `volumeMinZ` and `atrMaxPct` entry filters
  - TP/SL, next-bar-open fills, fee/slippage/funding and exit handling from
    the existing `backtestBars` engine.
- `lib/__tests__/indicators.test.ts`: unit tests for the indicator helpers.
- `scripts/research-indicators-walkforward.ts`: Hyperliquid 1h same-venue
  backtest + walk-forward (30d warmup, train 30d / test 15d / step 15d).

## Proper engine results (Hyperliquid 1h BTC/ETH/SOL, 180d, post 30d warmup)

Average across the 3 coins; fees 0.045% + slippage 0.05% per side; TP 3%,
SL 2%; funding included.

| Variant | Return | Max DD | Sharpe | Trades | Win rate |
|---|---:|---:|---:|---:|---:|
| `rules-momentum` | **-8.57%** | 20.21% | -0.66 | 242 | 40.0% |
| `momentum+funding` | -25.02% | 28.76% | -2.00 | 421 | 34.9% |
| `rules-mean-reversion` | -20.80% | 29.45% | -1.60 | 309 | 45.6% |
| `rsi6-reversion` | -58.00% | 59.36% | -4.96 | 897 | 55.3% |
| `rsi12-reversion` | -27.24% | 38.73% | -1.96 | 408 | 48.4% |
| `macd-trend` | -46.53% | 49.67% | -3.36 | 851 | 32.1% |
| `ema20-50-trend` | -46.71% | 50.83% | -2.84 | 627 | 35.0% |
| `rsi6-macd-combo` | -45.98% | 46.87% | -6.86 | 742 | 46.3% |
| `rsi6-macd-vol-atr` | -40.47% | 41.25% | -6.12 | 665 | 45.1% |

### Walk-forward (select best on train 30d, test next 15d)

- Picks: `rules-momentum` 6/8, `rules-mean-reversion` 1/8,
  `ema20-50-trend` 1/8.
- **OOS compounded return: -32.79%**, max DD **32.94%**, positive folds
  **2/8**.

## Critical takeaway

- The earlier quick daily-rebalance probe showed RSI+MACD +8.7%, but with the
  real engine (TP/SL, next-bar-open, fees, turnover, funding) it is **-46%**:
  high-frequency indicator rules are destroyed by costs and whipsaw.
- RSI/MACD/EMA indicators are now available in the engine, but none of these
  naive rules is validated or live-ready. No live strategy switch.
- Next research should focus on lower-turnover variants, regime filters,
  multi-timeframe confirmation and longer walk-forward windows — not adding
  more indicators blindly.

## Follow-up: RSI filter on momentum (Gate 730d 2h + 400d 1h)

Added `momentum_filtered` indicator mode: primary momentumZ + funding score,
with RSI(6) obstruction filter (`rsi < overbought` for longs, `rsi > oversold`
for shorts), optional MACD confirmation, and optional volume/ATR filters.

### Full sample

| Variant | 730d 2h return / DD / Sharpe / trades | 400d 1h return / DD / Sharpe / trades |
|---|---|---|
| rules-momentum | -38.69% / 46.40% / -1.71 / 580 | -10.08% / 27.79% / -0.28 / 532 |
| momentum+funding | -30.26% / 40.03% / -1.18 / 688 | -23.44% / 41.18% / -0.82 / 624 |
| rules-mean-reversion | -33.96% / 48.96% / -1.17 / 758 | -53.17% / 57.49% / -2.45 / 712 |
| mom-filter-rsi-0.45 | -18.69% / 28.34% / -1.14 / 325 | -6.33% / 19.08% / -0.28 / 331 |
| mom-filter-rsi-macd-0.45 | -13.10% / 21.56% / -1.19 / 282 | -18.33% / 21.93% / -1.73 / 288 |
| **mom-filter-rsi-0.6** | **+0.37% / 8.54% / 0.13 / 71** | **+5.51% / 6.25% / 0.46 / 88** |
| mom-filter-rsi-vol-atr | -16.02% / 27.36% / -1.02 / 297 | -4.51% / 17.21% / -0.19 / 307 |

### Strict walk-forward

- **730d 2h** (train 90d / test 30d / step 30d): OOS **-35.83%**,
  max DD 38.04%, positive folds **5/15**; picks `mom-filter-rsi-0.6` 8 times,
  `rules-mean-reversion` 3, `mom-filter-rsi-vol-atr` 3, `rules-momentum` 1.
- **400d 1h** (train 60d / test 30d / step 30d): OOS **-8.86%**,
  max DD 14.38%, positive folds **6/9**; picks `mom-filter-rsi-0.6` 5 times,
  `momentum+funding` 2, others 1 each.

**Verdict:** RSI filtering materially reduces drawdown and turnover versus raw
momentum (730d 2h DD 46% -> 8.5%, trades 580 -> 71; 400d 1h DD 28% -> 6.3%,
trades 532 -> 88), and `mom-filter-rsi-0.6` is the best candidate so far — but
walk-forward OOS is still negative and Sharpe is below the validation gate.
Paper-only watchlist; no live switch.

## Follow-up 2: trend filter / cooldown / higher entry (Gate 730d 2h + 400d 1h)

Added optional `useTrendFilter` (EMA20 > EMA100 for longs, inverse for shorts),
`cooldownBars` after exit, and tested higher entry (0.8) plus tighter filters:

| Variant | 730d 2h full | 400d 1h full |
|---|---|---|
| mom-filter-rsi-0.6 | +0.37% / DD 8.54 / 0.13 / 71 trades | +5.51% / DD 6.25 / 0.46 / 88 trades |
| mom-filter-rsi-0.8 | 0% / 0 trades (too strict) | 0% / 0 trades |
| mom-filter-rsi-macd-0.6 | -2.04% / DD 8.09 / -0.28 / 62 | -2.77% / DD 6.03 / -0.57 / 72 |
| **mom-filter-rsi-0.6-trend** | **+1.20% / DD 8.93 / 0.24 / 61** | **+4.85% / DD 6.63 / 0.40 / 81** |
| mom-filter-rsi-0.6-trend-va | -1.45% / DD 8.75 / -0.10 / 54 | +3.28% / DD 6.71 / 0.28 / 67 |
| mom-filter-rsi-0.8-trend-cd | 0% / 0 trades | 0% / 0 trades |

Walk-forward with these added variants:

- **730d 2h**: OOS **-17.28%** (improved from -35.83%), max DD 18.38%,
  positive folds **5/15**; selections split across 6 variants.
- **400d 1h**: OOS **-6.33%** (improved from -8.86%), max DD 9.88%,
  positive folds **4/9**.

The trend filter slightly improves `mom-filter-rsi-0.6` (Sharpe 0.13 -> 0.24
on 2h, 0.46 -> 0.40 on 1h mix; DD similar) and reduces OOS loss, but OOS is
still negative and below validation gate. Entry 0.8 is too strict (0 trades).
Keep `mom-filter-rsi-0.6` / `mom-filter-rsi-0.6-trend` in paper watchlist only;
no live switch.

## Other existing engine families (Hyperliquid 1h, 180d, proper engine)

Quick check of non-indicator families (same 30d warmup, average BTC/ETH/SOL):

| Variant | Return | Max DD | Sharpe | Trades |
|---|---:|---:|---:|---:|
| funding-carry 0.00002 | -7.58% | 9.53% | -1.45 | 72 |
| funding-carry 0.00001 | -39.86% | 42.18% | -2.55 | 1082 |
| trend-24 entry 0.002 | -51.50% | 55.98% | -3.18 | 877 |
| trend-24 entry 0.005 | -36.67% | 46.32% | -2.03 | 686 |
| breakout-24 | -52.04% | 53.10% | -5.84 | 1171 |
| breakout-48 | -38.56% | 40.61% | -4.36 | 754 |

All are negative after fees/slippage/funding; perp-only funding carry is not the
same as institutional delta-neutral spot+perp basis. Next research candidates
are liquidation-cascade fade (using Gate liquidation fields already cached),
delta-neutral spot+perp basis paper simulation, and positioning-aware
cross-sectional relative value; HFT/market making is out of scope for our
infrastructure.

## Exploratory liquidation-cascade fade (Gate cached 171d, quick daily probe)

Signal: `liqNet = (longLiqUsd - shortLiqUsd) / openInterestUsd`, rolling
z-score over W hours; long when z >= threshold (longs flushed), short when
z <= -threshold; daily rebalance; costs + funding; only 171 days and **not yet
in backtestBars** (MarketBar has no liquidation fields).

| Window / threshold | Return | Max DD | Sharpe | Turns | Recent 60d |
|---|---:|---:|---:|---:|---:|
| W=168, th=1.0 | +11.33% | 10.70% | 1.74 | 114 | +11.69% |
| W=168, th=1.5 | +6.67% | 9.26% | 1.24 | 86 | +9.58% |
| W=168, th=2.0 | +5.98% | 7.04% | 1.28 | 68 | +8.32% |
| W=336, th=1.0 | +9.08% | 11.06% | 1.43 | 102 | +12.27% |
| W=336, th=1.5 | +9.44% | 9.14% | 1.65 | 80 | +12.14% |
| W=336, th=2.0 | +4.78% | 8.37% | 0.98 | 70 | +7.47% |

This is promising and low-turnover, but needs the same strict walk-forward and
proper engine integration (liquidation fields in MarketBar / Gate feed) before
any promotion; no live use.

## Regime / volatility overlay

`mom-filter-rsi-0.6-trend` uses EMA20/EMA100 trend confirmation; volume/ATR
filters and cooldown were tested (see Follow-up 2). Trend confirmation reduced
OOS losses but did not turn OOS positive. Next overlay to test would be
vol-targeting / drawdown throttle in position sizing, which is not yet in the
backtester.

## Liquidation fade in formal engine (Gate cached 171d, backtestBars)

Added `MarketBar.longLiqUsd/shortLiqUsd/openInterestUsd`, family
`liquidation_fade` (rolling z-score of net long/short liquidation / OI) and
`scripts/research-liquidation-fade-engine.ts`.

Frequent variant (`exit |z| < 0.3`, TP 5% / SL 3%) is clearly negative
(-18.7% to -36.1%, 313–605 trades): the quick daily probe's positive result
did not survive next-bar-open/TP/SL/fee semantics.

Rare variant (`exit = 0`, wide TP/SL 50%) reports large positive returns
(+28.7% to +106.7%) but only **7 trades across all 3 coins over 150 days**,
below the 10-trade gate. Walk-forward picks these rare variants and reports
+12.87% OOS / max DD 21.11% / 5/8 positive, but the result is dominated by a
handful of held positions and is not reliable.

**Critical engine caveat found:** `backtestBars` does not mark open positions
to market on each bar (equity only moves on funding/fees/close), so drawdown
and Sharpe are distorted for long-held, low-turnover positions. High-turnover
results are less affected. Liquidation fade is not promoted; fix mark-to-market
metrics first, then require >=10 trades and higher event thresholds.

## Mark-to-market fix (2026-12-19)

Fixed `backtestBars` to mark open positions to market every bar and only update
realized equity on funding/fees/close. Re-ran research:

- Liquidation `exit0` variants now show realistic drawdown: e.g.
  `liq-W168-th1.5-exit0` +106.73% but DD **22.23%**, Sharpe **3.43**, still
  only **7 trades** full sample; walk-forward OOS +14.41%, max DD 18.77%,
  6/8 positive — still below trade-count gate and heavily concentrated.
- Frequent liquidation variants remain negative (-18.7% to -36.1%).
- Filtered momentum corrected OOS:
  - 730d 2h: -18.04%, max DD 19.13%, 5/15 positive
  - 400d 1h: -1.57%, max DD 8.73%, 5/9 positive; full-sample
    `mom-filter-rsi-0.6` +5.51%, DD 6.91%, Sharpe 0.52, 88 trades
- RSI/MACD/EMA/trend/breakout/funding-carry families remain negative after
  corrected metrics; no live switch.

## Delta-neutral spot+perp basis probe (Gate 171d, not yet formal engine)

Added `scripts/research-basis-carry.py`: long spot / short perp equal notional,
enter when 24h average annualized funding >= threshold, exit when <=
threshold/2 or 0; cost assumed 25bp per entry/exit (spot 10bp + perp 5bp +
slippage); spot/perp basis PnL + funding included.

| Entry / exit threshold | Return | Max DD | Trades | Exposure |
|---|---:|---:|---:|---:|
| 5% / 0% | -6.45% | 6.46% | 190 | 0.58 |
| 10% / 0% | -1.37% | 1.37% | 44 | 0.14 |
| 10% / 5% | -1.71% | 1.71% | 48 | 0.07 |
| 15% / 0% | 0% (no entries) | 0% | 0 | 0 |

Funding collected was positive but taker/entry-exit costs ate it; basis PnL was
small. Delta-neutral basis is only viable with maker/low fees, scale, and
careful rebalancing; not a live candidate at our current size.

## Risk overlay: vol targeting + drawdown throttle (2026-12-22)

`backtestBars` options now support `volTargetPct`, `volLookback` (default 168h),
`drawdownThrottlePct` and `drawdownThrottleScale`; entry notional scales down
when realized annualized vol exceeds target or when current drawdown exceeds
the throttle threshold.

Hyperliquid 1h 180d:

| Scenario | mom-filter-rsi-0.6-trend | rules-momentum |
|---|---|---|
| Base | -1.28% / DD 10.55% / -0.25 | -9.45% / DD 21.03% / -0.72 |
| volTarget 30% | -0.45% / DD 6.23% / -0.24 | -1.77% / DD 10.85% / -0.25 |
| volTarget 40% | -0.10% / DD 7.38% / -0.10 | -2.54% / DD 13.79% / -0.28 |
| volTarget 50% | -0.12% / DD 8.03% / -0.08 | -4.05% / DD 16.04% / -0.39 |
| ddThrottle 10% -> 0.5x | -1.37% / DD 10.60% / -0.40 | -6.16% / DD 17.76% / -0.66 |
| volTarget 40% + ddThrottle 10% | -0.10% / DD 7.38% / -0.10 | -2.25% / DD 12.79% / -0.30 |

Vol targeting materially reduces drawdown/losses (especially raw rules-momentum:
DD 21% -> 10.9%), but both strategies remain negative; overlay is risk control,
not alpha.

### Gate data overlay check (730d 2h + 400d 1h)

Applied the overlay to `mom-filter-rsi-0.6-trend` on Gate walk-forward:

| Protocol | Variant | Full return / DD / Sharpe | Walk-forward OOS |
|---|---|---|---|
| 730d 2h | base | 1.20% / 9.72% / 0.23 | — |
| 730d 2h | vol30 / vol40 | 1.78% / 3.62% / 0.47; 2.26% / 4.81% / 0.46 | **-0.96% / DD 2.85% / 8/15 positive** |
| 400d 1h | base | 3.93% / 7.62% / 0.33 | — |
| 400d 1h | vol30 / vol40 | 2.63% / 5.10% / 0.43; 3.20% / 6.52% / 0.39 | **+3.39% / DD 2.42% / 5/9 positive** |

Overlay reduces drawdown substantially and makes the 400d 1h OOS positive, but
730d 2h OOS is still slightly negative; not yet at validation gate. Keep
`mom-filter-rsi-0.6-trend + volTarget 30-40%` as paper-only watchlist; no live.

## Execution-cost model + stress sensitivity (2026-12-19)

`backtestBars` options now support `feeRate`, `slippageRate` and
`impactBpsPerPctVolume` (linear market impact per 1% of hourly bar volume,
capped at 5%). Defaults preserve old baselines.

Hyperliquid 1h 180d cost stress (post 30d warmup):

| Strategy | Base | 2x cost | 3x cost | Base + 10bp/%vol impact |
|---|---:|---:|---:|---:|
| mom-filter-rsi-0.6-trend | -1.68% / DD 10.57 / -0.28 | -7.16% / 13.16 / -1.09 | -12.17% / 16.03 / -1.84 | -1.96% / 10.68 / -0.32 |
| rules-momentum | -8.57% / DD 20.56 / -0.66 | -19.90% / 27.19 / -1.73 | -32.74% / 36.22 / -3.17 | -9.08% / 20.79 / -0.70 |

Fee sensitivity is high; market impact is small at the $10k notional test size
against Hyperliquid majors. Any candidate needs to remain positive under 2x
costs; current candidates do not.
