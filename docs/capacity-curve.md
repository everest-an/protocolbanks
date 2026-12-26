# Capacity curve

> Research gate: a strategy with an unknown capacity cannot take size.
> Code: `lib/strategies/capacity.ts` — pure, no I/O.

## What it does

`capacityCurve({ family, params, market, sizesUsd?, impactBpsPerPctVolume? })`
re-runs the same strategy (same bars, same 0.045% fee + 0.05% slippage) at
several real capital sizes: `10k / 100k / 1M / 10M` by default. Each run sets
the backtest's starting capital (`BacktestOptions.initialEquityUsd`) so the
linear impact model sees real dollar participation:

```
participationPct = notionalUsd / (bar.v * bar.close) * 100
impact          = impactBpsPerPctVolume * participationPct / 10_000   (capped at 5%)
slippage        = baseSlippage + impact
```

`impactBpsPerPctVolume` defaults to 10 bps per 1% of hourly bar volume.

## Output

- `points[]` — `{ sizeUsd, returnPct, sharpe, maxDrawdownPct, trades, feesUsd }`
- `capacityUsd` — largest tested size that still passes the walk-forward gate
  (`returnPct > 0`, `Sharpe > 0.5`, `maxDrawdownPct <= 15`); `null` if none pass.

## Limits

- Linear impact model; no order-book depth, no maker rebates, no queue latency.
- Uses the backtest's single-position, full-equity sizing; a real portfolio
  allocation changes participation.
- `backtestCrossSectional` has no USD sizing yet, so capacity currently covers
  the single-asset families only.
