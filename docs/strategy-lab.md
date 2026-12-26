# Strategy Lab

The Strategy Lab is the sourcing and evaluation layer above the trading engine. It
finds strategy ideas, records where they came from, and moves them through a
gated pipeline. The trading engine (`lib/trading/agent.ts`) still owns execution,
budgets, risk limits and the live Hyperliquid wallet.

**Phase 1 (current): discovery and catalog only.** No downloaded code is cloned,
installed or executed. The catalog is a list of public provenance records.

## Pipeline

| Stage | What happens | Can trade? |
|---|---|---|
| discovered | Public metadata captured from GitHub or a submitted link | no |
| screened | Passed the safe-DSL tournament (or manual review for code) | no |
| paper | Forward-tested on simulated fills | no real funds |
| shadow | Live data, signals recorded, no orders | no |
| live | Approved deployment with a capped budget | yes |

A candidate only moves forward; the discovery upsert never moves it back.

## Sources

- **GitHub** — Search API across Hyperliquid, funding, momentum, perpetuals,
  market-making and backtest queries. Stores repo name, URL, SPDX license,
  stars, language, topics and timestamps.
- **Manual** — A GitHub repo, article or research link submitted from the
  Strategy Lab. GitHub metadata is fetched only for `github.com` URLs.
- **X / Twitter** — Submitted links are stored as **logic**, not code. No
  scraping. If `X_BEARER_TOKEN` is configured later, the official API can add
  the post text.

Discovery runs from `/api/cron/strategy-discovery` every six hours
(`vercel.json`). It needs no user session; `GITHUB_TOKEN` raises the GitHub rate
limit.

## Tournament

The tournament evaluates **safe parameter variants**, not downloaded code:

- Families: momentum (± funding tilt), mean reversion, funding carry, trend
  (fast/slow SMA), breakout (closing-price Donchian).
- 47 variants over BTC, ETH and SOL 1h perpetual candles, including a
  cross-sectional momentum family (now wired into the runtime: long-top /
  short-bottom legs rotated on the rebalance clock).
- 90 days of data, split into three 30-day windows; each variant is scored on
  the full period and on every window.
- Fees: 0.045% per side; slippage: 0.05% per side; funding charged hourly on
  the open notional.
- Entry is filled at the next bar open (no close-price lookahead); stops and
  takes use the bar's high/low.
- Output: return, buy-and-hold, max drawdown, Sharpe, trades, win rate, fees,
  funding, per-window returns and per-coin detail.

The first tournament is a **90-day screen**, not validation. It is kept for
ranking/paper selection, but its winner is marked `provisional` until the
walk-forward v2 passes. See [Strategy validation v2](strategy-validation-v2.md).

A variant passes the screen when it is profitable, Sharpe-positive, has at
least 20 trades, max drawdown ≤ 20%, and the most recent 30-day window is
positive. The best screen variant moves its curated candidate to `screened`
with `validation_status = provisional`. No real order is placed.

Endpoints:

- `POST /api/strategies/tournament` — authenticated run (90 days).
- `GET /api/strategies/tournament` — latest leaderboard.
- `GET /api/cron/strategy-tournament` — daily cron at 04:15 UTC.

## Paper deployment

A `screened` logic strategy can be deployed to the account's paper ledger from
Strategy Lab.

- Deployment stores the passing evaluation's exact params (family, lookback,
  entry, exit, TP/SL, funding tilt) and a $500 paper budget.
- The paper ledger is reset, and the agent runs only BTC / ETH / SOL with that
  parameter set. It is still the existing agent: real market data, simulated
  fills, same risk guards (max positions, daily loss, approval mode).
- Trades are attributed with `strategy_deployment_id`; open and closed paper
  fills are both recorded.
- A cron ticks active paper deployments every 15 minutes, so forward testing
  continues while the dashboard is closed.
- One active deployment per wallet; deploying another ends the previous one.
  "Stop paper" pauses new entries and leaves exits running.
- The cockpit label shows the deployed strategy name.

Endpoints:

- `GET /api/strategies/deployments` — active deployment + metrics.
- `POST /api/strategies/deployments` — `{ candidateId }`.
- `POST /api/strategies/deployments/stop` — `{ id }`.
- `GET /api/cron/strategy-paper` — 15-minute paper tick.

Auto-promotion to shadow/live is still the next phase. No real order is placed
by a paper deployment.

## Security model

- **No execution in the web app.** The Next.js process and Vercel functions must
  never run downloaded code.
- **Separate sandbox worker (later phase).** Untrusted code will run only in a
  dedicated worker with: no network, non-root user, read-only root filesystem,
  ephemeral workspace, seccomp/AppArmor, CPU/memory/PID/time limits, and no
  platform secrets or wallet keys. It returns a signal series, not arbitrary
  commands.
- **Logic strategies** are reproduced in our safe parameter DSL (entries,
  exits, filters, sizing) and never turned into executable code.
- **License gate.** GPL/AGPL code is research only and is not copied into this
  repository. MIT/Apache code can be adapted with attribution. Unknown licenses
  stay at `NOASSERTION` and cannot reach live.
- **No auto-execution during discovery.** Submitting a URL only writes metadata.

## Privacy

- The public catalog contains public repository metadata and submitted URLs.
- `submitted_by` is stored for attribution/abuse handling and is **never**
  selected by the catalog API.
- No prompts, credentials, private repo contents or wallet balances are stored.
- X/article submissions store the URL and the submitter's notes; the notes
  should not contain personal or confidential information.

## Automatic promotion (later phase)

The product will allow automatic promotion, but only through hard gates. The
default remains conservative:

1. Tournament: positive out-of-sample return after fees/slippage, max drawdown
   under the configured ceiling, minimum trade count, and no single-window
   overfit.
2. Paper: minimum forward-test duration and trade count.
3. Shadow: minimum live-data period with no order.
4. Live probation: a small fraction of the account budget, one strategy at a
   time, with daily loss and kill switches.
5. Rollback: the previous strategy revision is restored automatically on a
   breach; the account owner can pause or revoke at any time.

Automatic promotion is disabled until the tournament and shadow stages exist.
The enabling flag will be explicit (`STRATEGY_AUTO_PROMOTE`) and scoped to the
owner, not a global default.

## API

- `GET /api/strategies?status=&q=&limit=` — authenticated catalog and stage counts.
- `POST /api/strategies` — submit `{ url, name?, notes?, strategyType? }`.
- `POST /api/strategies/tournament` — run the safe-DSL tournament.
- `GET /api/strategies/tournament` — latest leaderboard.
- `GET /api/strategies/deployments` — active paper deployment + metrics.
- `POST /api/strategies/deployments` — deploy `{ candidateId }`.
- `POST /api/strategies/deployments/stop` — stop `{ id }`.
- `GET /api/cron/strategy-discovery` — cron-only discovery run.
- `GET /api/cron/strategy-tournament` — cron-only tournament run.
- `POST /api/strategies/validation-1h` — exact 1h check.
- `GET /api/cron/strategy-paper` — 15-minute paper deployment tick.
- `GET /api/cron/strategy-validation-1h` — daily 04:50 UTC.

## Database

- `strategy_candidates` — migration `scripts/046_strategy_candidates.sql`.
- `strategy_evaluations` + candidate score fields — migration
  `scripts/047_strategy_tournament.sql`.
- `strategy_deployments` + trade attribution — migration
  `scripts/048_strategy_deployments.sql`.

The catalog is platform-wide (no tenant RLS); `submitted_by` is internal.
`strategy_deployments` is wallet-scoped with RLS. `TradeRecord` now carries
`strategy_deployment_id` for attribution.
