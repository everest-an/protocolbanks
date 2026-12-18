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
