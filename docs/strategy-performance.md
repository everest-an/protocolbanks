# Strategy performance & leaderboard (P0)

This is the first read-only layer of the strategy-market upgrade: one server-side
performance engine, one leaderboard API, and branded CSV/PDF exports. It does
**not** touch the trading ledger, execution path, mandate enforcement, or order
placement.

## Modules

| File | Role |
|---|---|
| `lib/strategies/performance.ts` | Pure performance engine + methodology constants |
| `lib/strategies/leaderboard.ts` | Leaderboard aggregation, ranking, CSV export, filename helper |
| `lib/strategies/leaderboard-pdf.ts` | Landscape A4 branded PDF report (logo, KPI cards, table, methodology, footer) |
| `lib/strategies/report-brand.ts` | Embedded brand mark / wordmark + website constants |
| `lib/__tests__/strategy-performance.test.ts` | Unit tests for metrics, ranking and branded exports |

## Metric definitions

- **Net PnL** — sum of closed `TradeRecord.pnl` (already net of fees and hourly
  funding; `fees` are reported separately and never subtracted twice).
- **ROI %** — `(ending equity - starting equity) / starting equity × 100`.
- **Max drawdown (MDD) %** — peak-to-trough on the equity curve.
- **Sharpe** — mean/std of daily equity returns, risk-free = 0, annualized by
  `sqrt(365)`. Needs at least two daily closes; otherwise `null`.
- **Win rate %** — winning closed trades / all closed trades.
- **Profit factor** — gross profit / gross loss; `null` when there are no losing
  trades.
- **Calmar** — annualized window ROI / MDD; `null` when MDD is zero or equity is
  missing.
- **Monthly consistency %** — share of active UTC calendar months with positive
  net PnL.
- **Confidence** — `trades / (trades + 50)`; `lowSample` is true below 20 trades.
- **Risk-adjusted score** — `ROI % / max(1, MDD %)` for the requested window.
- **Windows** — `7d`, `30d`, `90d`, `180d`, `all`, each computed independently
  against the same `now`.

Equity source order:

1. Account equity snapshots (`TradingAccount.state_json.equity` `{t, v}`), using
   the last snapshot at or before the window cutoff as the window baseline. If
   history does not reach the cutoff, the earliest snapshot inside the window is
   used. `equitySource = "snapshot"`.
2. If no snapshot exists in the window, a realized-equity curve is built from
   `startingEquity` and closed trades. `equitySource = "realized_trades"`.
3. If neither exists, ROI/Sharpe/Calmar/score are `null` and MDD is 0.
   `equitySource = "none"`.

The response always includes the full methodology string; paper vs live mode is
labelled on each entry. Past performance is not a guarantee of future results.

## Leaderboard

`GET /api/strategies/leaderboard?window=30d&sort=score&limit=50`

- Public, read-only, server-computed. No wallet addresses are returned.
- P0 scope: active/paused **platform competition seats** (`owner_address = "platform"`).
  User-owned deployments and public visibility controls come with the
  `StrategyDefinition` phase — see [strategy-definitions.md](strategy-definitions.md)
  for profiles, visibility, forks and per-strategy reports.
- Eligible for ranking: `proposalSource !== "fallback"` and at least 5 closed
  trades in the selected window and a non-null score. Ineligible entries are
  returned after ranked entries with an `unrankedReason`.
- `sort`: `score` (default), `pnl`, `roi`, `drawdown` (ascending), `sharpe`,
  `winRate`, `confidence`.
- `window`: `7d`, `30d` (default), `90d`, `180d`, `all`.
- `limit`: 1–200 (default 50).
- Each entry carries `metrics` for the selected window plus `windows` for every
  window; it also includes the existing seat metadata (provider, model, family,
  stage, rationale, hypothesis, stated confidence, status, open trades).

## Branded exports

`GET /api/strategies/leaderboard/export?format=csv|pdf&window=30d&sort=score&limit=100`

- **CSV** — starts with ProtocolBANKS metadata (`Brand`, `Website`, `Logo`,
  `Window`, `Sort`, `Generated At`, `Export Filename`, `Methodology`,
  `Disclaimer`), then the full ranked table, then a brand/website footer row.
- **PDF** — landscape A4 report with:
  - ProtocolBANKS wordmark header + `protocolbanks.com · @0xPrococolBank`
  - KPI cards (ranked strategies, top strategy, total net PnL, median MDD)
  - ranked table with positive/negative colouring and muted unranked rows
  - methodology & risk disclosure panel
  - footer on every page with logo mark, `ProtocolBANKS · protocolbanks.com · @0xPrococolBank`,
    generation date and page numbers
- Both set `Content-Disposition: attachment` with a deterministic filename:
  `protocolbanks-strategy-leaderboard-<window>-<YYYY-MM-DD>.<csv|pdf>`.

Example:

```bash
curl -s "https://www.protocolbanks.com/api/strategies/leaderboard?window=30d" | jq .
curl -s -o leaderboard.csv "https://www.protocolbanks.com/api/strategies/leaderboard/export?format=csv&window=30d"
curl -s -o leaderboard.pdf "https://www.protocolbanks.com/api/strategies/leaderboard/export?format=pdf&window=30d"
```

## Explicit non-goals for P0

- No strategy marketplace, Fork, visibility controls, Signal Board, or copy
  trading yet.
- No Binance/HTX market data yet.
- No changes to `TradeRecord`, `StrategyDeployment`, trading execution, mandate
  risk checks, or Hyperliquid order placement.
- Metrics are informational; they do not constitute investment advice.
