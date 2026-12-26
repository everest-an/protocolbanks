# Model competition (paper-only)

Multiple rule-based and model-based agents run side by side with separate virtual
accounts. The paper cron ticks every seat independently; a leaderboard ranks
them, and only a seat that meets the promotion gates can be approved for live
review. Live execution is still manual; auto-live stays off.

## Seats

Seats are **per owner wallet** (`owner_address`). The platform demo uses the
reserved owner `platform`; a customer's seats are created under their connected
wallet. Wallets are deterministic from `owner + slug`, so two customers can both
have a `rules-momentum` seat without sharing state.

Each seat gets:

- a deterministic paper wallet (`0x` + hash of the slug; no private key),
- a `$500` paper `TradingAccount`,
- an active paper `StrategyDeployment` and a `StrategyCandidate`
  (`source_type = competition`),
- its own strategy parameters, selected either by a rule baseline or by a model.

Default seats (6):

| Seat | Provider | Model |
|---|---|---|
| `rules-momentum` | rules | momentum baseline (24h, entry 0.8) |
| `rules-mean-reversion` | rules | mean-reversion baseline (24h, entry 1.5) |
| `nemotron-super` | OpenRouter | `nvidia/nemotron-3.5-super-vl:free` |
| `nemotron-nano` | OpenRouter | `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free` |
| `lfm-3` | OpenRouter | `liquid/lfm-3-1.7b:free` |
| `deepseek-chat` | DeepSeek | `deepseek-chat` (configured key; cheap fallback) |

Free OpenRouter availability changes. If a model errors, is rate-limited, or
returns invalid JSON, the seat falls back to a deterministic rule baseline and
records `proposal_source = fallback` + `last_error`; it still competes.

## Model proposal schema

Models may only choose parameters for the existing runtime families
(`momentum`, `mean_reversion`, `funding_carry`). They cannot set leverage,
widen risk, or place orders directly.

```json
{
  "family": "momentum",
  "lookback": 24,
  "entry": 0.8,
  "exit": 0.2,
  "fundingWeight": 0,
  "takeProfitPct": 0.03,
  "stopLossPct": 0.02,
  "rationale": "short reason",
  "hypothesis": "economic mechanism, expected regime, and what would invalidate it",
  "confidence": 0.55
}
```

Ranges are clamped in `parseCompetitionProposal` (lookback 6–96; momentum entry
0.3–1.5; mean-reversion entry 0.8–2.5; funding-carry entry 0.000005–0.00005;
TP 1–5%; SL 1–3%; `confidence` 0–1, default 0.5; `hypothesis` ≤ 300 chars).
`hypothesis` and `confidence` are stored on the seat `params`.

## Hypothesis, confidence & calibration

Each LLM proposal states a falsifiable hypothesis (mechanism + expected regime +
invalidation) and a subjective confidence (0–1) that the exact parameters have
positive expectancy after fees. The leaderboard exposes `hypothesis` and
`confidence` per seat and a top-level `calibration` array
(`modelCalibration` in `lib/strategies/competition.ts`):

- only `proposal_source = llm` seats with at least `MIN_RANKED_TRADES` closed
  trades are counted;
- outcome = 1 when the seat's excess (or raw) return is positive, else 0;
- per model: `seats`, `meanConfidence`, `hitRate`, `brier = mean((confidence −
  outcome)²)` (lower is better), sorted by Brier ascending.

Calibration is a research signal about the model — not a promotion input;
promotion still requires the paper gates.

## Weekly re-proposal

`reproposeStaleSeats(owner, now)` picks active, unpromoted, non-rule seats whose
`last_proposed_at` is at least `REPROPOSAL_DAYS` (7) old, asks the model again,
and replaces the seat + active paper deployment params (same ledger keeps
running) with the new proposal; the model's cached trading agent is invalidated.
A failed model call keeps the old params and records `last_error` /
`last_proposed_at`. `ensureAllCompetitionSeats` (daily cron) calls it per owner.

## Leaderboard and promotion

`GET /api/strategies/competition` returns equity, return %, max drawdown, net
PnL, fees, **BTC buy & hold benchmark / excess return**, closed/open trades,
win rate, `rankScore`, rank and `ranked`. The response also carries a top-level
`benchmark` block: BTC buy & hold over the race window plus the cash control
(0%).

**Ranking.** A seat is ranked only when it is not a fallback seat and has at
least `MIN_RANKED_TRADES` (5) closed trades. Ranked seats are ordered by
`rankScore = (returnPct − benchmarkReturnPct, or returnPct when the benchmark is
unavailable) ÷ max(1, maxDrawdownPct)`; unranked seats keep `rank = 0` (shown as
“—”) and sort after the ranked table. A seat that cannot beat cash (0%) must
not lead a race.

**Costs.** Paper seats and the validation backtest share one cost model:
fee 0.045% + slippage 0.05% per side, plus **hourly funding on the open
notional** (`fundingAccrualUsd` in `lib/trading/risk.ts`; booked into position
PnL each tick, whole hours only). `TradeRecord.pnl` is already net of fees and
funding; `TradeRecord.fees` is the round-trip fee (entry + exit). The leaderboard
`netPnl` is the sum of `pnl` — it never subtracts `fees` a second time.

A seat is **eligible** for promotion only when all are true:

- active, not a `fallback` seat,
- at least `MIN_PROMOTION_DAYS` = 30 days since the seat started,
- at least `MIN_PROMOTION_TRADES` = 20 closed trades,
- positive return (`returnPct > 0`),
- max drawdown ≤ 10%,
- positive net PnL **after a 2× fee stress** (the round-trip fees are charged a
  second time) **and** the estimated performance fee:
  `netPnl − fees − estimatedFee > 0` (reported as `metrics.stressNetPnlAfterFee`).

`POST /api/strategies/competition/promote` marks an eligible seat `promoted`
and the candidate `screened` for live review. It does **not** open a live order;
live execution still requires the normal operator path, and a live pilot in turn
requires `validation_status` to be `provisional` or `validated` (a promoted
paper seat is no longer a waiver).

## Strategy usage fee

- External wallets: **20% performance fee on positive net profit** (default,
  configurable via `STRATEGY_PERFORMANCE_FEE_PCT`, 0–50).
- Owner wallet `0xbf0d7119f553eb5f85c9806f0849f9c86a9b768c` and the `platform`
  demo are exempt; additional exemptions via `STRATEGY_FEE_EXEMPT_WALLETS`
  (comma-separated, overrides the default list).
- The leaderboard shows estimated fee/net-after-fee per seat and the applicable
  policy in the panel footer. Promotion requires positive net **after** estimated
  fee.
- This is an accounting/estimate policy. Paper seats never charge real money;
  actual live collection still requires an authorized settlement/invoice path
  (Protocol Bank remains non-custodial).

## Web / Telegram controls

No OpenCode or local CLI is needed by customers. The models and API keys live
on the server.

**Web (Strategy Lab):**

- connected wallet → `Model competition` panel → `Start competition` creates
  that wallet's 6 seats (server calls the models);
- `Pause` / `Resume` controls pause or resume a seat's paper tick;
- `Promote` only appears for that wallet's eligible seats;
- `GET/POST /api/strategies/competition` and `POST .../promote` are scoped to
  the authenticated wallet; one customer cannot read or change another's seats.

**Telegram (bound account):**

- `/comp` or `/comp list` — show your seats/leaderboard (read-only in groups);
- `/comp start` — create your 6 paper seats (private chat);
- `/comp pause <seat>` / `/comp resume <seat>` — pause/resume a paper seat;
- `/comp promote <seat>` — promote an eligible seat to live review;
- binding is `/start <code>` from Settings → Telegram; `/unbind` removes it.

Mutations are private-chat only; groups can only view.

## Scheduling / operations

- `POST /api/strategies/competition` seeds the authenticated wallet's seats.
- `GET /api/cron/strategy-competition` runs daily at 05:05 UTC, ensures the
  `platform` demo seats and repairs existing per-owner seats.
- `GET /api/cron/strategy-paper` (every 15 minutes) ticks every active paper
  deployment, including competition seats.
- Manual seed script: `scripts/seed-competition.ts` (platform seats; use
  `--env-file` / `DOTENV_CONFIG_PATH` with the deployment env).

## Limits

- Proposals are generated at seat creation and refreshed weekly (7 days) by the
  daily cron; the paper ledger keeps running across a re-proposal, so a seat's
  long-run stats mix proposal eras (its `lastProposedAt` shows the current era).
- Free models can be slow, rate-limited, or return reasoning-only/empty content;
  fallback seats are labelled, not hidden, are not ranked and cannot be promoted.
- Paper accounts use simulated fills on real Hyperliquid data with fee + slippage
  + hourly funding; no real funds, no private keys, no custody.
- A 7-day paper streak is not a validation claim; it is only a ticket to human
  review. The 2-year walk-forward and exact 1h gates remain the validation
  standard, and a live pilot requires provisional/validated status.
- See [strategy principles](strategy-principles.md) for the ranking, benchmark
  and research-discipline rules.

## Code

- `lib/strategies/competition.ts` — seats, model proposals, leaderboard, promotion.
- `components/competition-panel.tsx` — Strategy Lab panel.
- `app/api/strategies/competition/*` — read/start/promote.
- `app/api/cron/strategy-competition/route.ts` — daily seed.
- `scripts/053_strategy_competition.sql` — table.
- `scripts/054_competition_per_wallet.sql` — `owner_address` and per-owner uniqueness.
- `lib/__tests__/strategy-competition.test.ts` — seat/model/parse tests.
