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

- Families: momentum (± funding tilt), mean reversion, funding carry.
- 29 variants over BTC, ETH and SOL 1h perpetual candles.
- 90 days of data, split into three 30-day windows; each variant is scored on
  the full period and on every window.
- Fees: 0.045% per side; slippage: 0.05% per side; funding charged hourly on
  the open notional.
- Entry is filled at the next bar open (no close-price lookahead); stops and
  takes use the bar's high/low.
- Output: return, buy-and-hold, max drawdown, Sharpe, trades, win rate, fees,
  funding, per-window returns and per-coin detail.

A variant passes when it is profitable, Sharpe-positive, has at least 20 trades,
max drawdown ≤ 20%, and the most recent 30-day window (the out-of-sample check)
is positive. The best passing variant moves its curated candidate from
`discovered` to `screened`. No real order is placed by the tournament.

Endpoints:

- `POST /api/strategies/tournament` — authenticated run (90 days).
- `GET /api/strategies/tournament` — latest leaderboard.
- `GET /api/cron/strategy-tournament` — daily cron at 04:15 UTC.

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
- `GET /api/cron/strategy-discovery` — cron-only discovery run.
- `GET /api/cron/strategy-tournament` — cron-only tournament run.

## Database

- `strategy_candidates` — migration `scripts/046_strategy_candidates.sql`.
- `strategy_evaluations` + candidate score fields — migration
  `scripts/047_strategy_tournament.sql`.

The catalog is platform-wide (no tenant RLS); `submitted_by` is internal.
`StrategyDeployment` (paper/shadow/live per wallet) arrives with the next phase.
