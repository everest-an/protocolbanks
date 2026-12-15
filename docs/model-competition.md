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
  "rationale": "short reason"
}
```

Ranges are clamped in `parseCompetitionProposal` (lookback 6–96; momentum entry
0.3–1.5; mean-reversion entry 0.8–2.5; funding-carry entry 0.000005–0.00005;
TP 1–5%; SL 1–3%).

## Leaderboard and promotion

`GET /api/strategies/competition` returns equity, return %, max drawdown, net
PnL, fees, closed/open trades, win rate and rank. A seat is **eligible** only
when all are true:

- at least 7 days since the seat started,
- at least 10 closed trades,
- positive net PnL (after fees),
- positive return,
- max drawdown ≤ 10%.

`POST /api/strategies/competition/promote` marks an eligible seat `promoted`
and the candidate `screened` for live review. It does **not** open a live order;
live execution still requires the normal operator path and existing gates.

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

- Proposals are generated when the seats are created; weekly re-proposal /
  seat rotation is not implemented yet.
- Free models can be slow, rate-limited, or return reasoning-only/empty content;
  fallback seats are labelled, not hidden.
- Paper accounts use simulated fills on real Hyperliquid data; no real funds,
  no private keys, no custody.
- A 7-day paper streak is not a validation claim; it is only a ticket to human
  review. The 2-year walk-forward and exact 1h gates remain the validation
  standard.

## Code

- `lib/strategies/competition.ts` — seats, model proposals, leaderboard, promotion.
- `components/competition-panel.tsx` — Strategy Lab panel.
- `app/api/strategies/competition/*` — read/start/promote.
- `app/api/cron/strategy-competition/route.ts` — daily seed.
- `scripts/053_strategy_competition.sql` — table.
- `scripts/054_competition_per_wallet.sql` — `owner_address` and per-owner uniqueness.
- `lib/__tests__/strategy-competition.test.ts` — seat/model/parse tests.
