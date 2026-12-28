# Strategy definitions, profiles & forks (P1)

P1 turns the P0 read-only leaderboard into a public strategy surface: every
competition seat now has a first-class `StrategyDefinition` record, a public
profile page, visibility controls, a definition-only fork, and branded
per-strategy CSV/PDF reports. It still does **not** touch the trading ledger,
execution path, mandate enforcement, or order placement.

## Data model

`strategy_definitions` (migration `scripts/057_strategy_definitions.sql`):

| Column | Meaning |
|---|---|
| `id`, `slug` | UUID and globally unique URL slug (`/strategy/<slug>`) |
| `owner_address` | Wallet or `platform` — never returned by public APIs |
| `name`, `summary`, `thesis` | Display metadata and falsifiable hypothesis |
| `family`, `params` | One of `momentum`, `mean_reversion`, `funding_carry` + clamped runtime params |
| `tags`, `source` | `manual` / `competition` / `fork` |
| `visibility` | `private` (owner only), `unlisted` (direct link, noindex), `public` (listed + indexed) |
| `status`, `version` | `active` / `archived`; `version` bumps when a seat re-proposes |
| `forked_from_id` | Self-relation to the source definition |
| `competition_seat_id` | Unique link to a `StrategyCompetitionSeat` (platform seats backfilled as public) |

- Parameter bounds live in `lib/strategies/params.ts` and are shared with
  `parseCompetitionProposal`, so definitions and seats validate identically.
- Platform competition seats are backfilled by the migration; the competition
  cron (`ensureCompetitionSeats` / `createSeat` / `reproposeStaleSeats`) creates
  and keeps seat definitions in sync. Other owners' seats stay private with an
  opaque `seat-<hash>` slug so no wallet data enters URLs.
- No existing tables, rows, deployments or trades are modified by the migration.

## Visibility & ownership

| Viewer | private | unlisted | public |
|---|---|---|---|
| Owner | view / edit | view / edit | view / edit |
| Anyone else | 404 | view profile (noindex) | view profile + listed |

- Owner-only writes: `PATCH /api/strategies/definitions/[id]` changes `name`,
  `summary`, `thesis`, `tags` and `visibility`. Parameters are immutable in P1
  (changing them is a later versioned-edit feature).
- Wallet addresses are never exposed: views carry `ownerLabel` (`ProtocolBANKS`
  for the platform, `Builder <6 hex>` pseudonym for wallets). Public profile
  pages, JSON and CSV/PDF reports contain no address.
- Archived definitions are hidden from non-owners.

## Fork semantics

`POST /api/strategies/definitions/[id]/fork` (authenticated via SIWE):

- Allowed only for **active public** definitions owned by someone else.
- Creates a private, version-1 copy in the caller's workspace with
  `source = "fork"`, `forked_from_id` set, cloned params/tags and name
  `<source name> (fork)` (bounded to 80 chars).
- A fork is a **definition only**: it creates no `StrategyDeployment`, no
  `TradingAccount`, no `TradeRecord`, and cannot place orders. Publishing or
  deploying a fork is a later phase.
- Non-public/archived/unknown sources return 404 (no existence leak); forking
  your own strategy returns 400.

## APIs

| Method | Path | Auth | Purpose |
|---|---|---|---|
| `GET` | `/api/strategies/definitions` | SIWE | List caller's own definitions |
| `POST` | `/api/strategies/definitions` | SIWE | Create private-by-default definition |
| `GET` | `/api/strategies/definitions/[id]` | SIWE | Owner-aware read by id or slug |
| `PATCH` | `/api/strategies/definitions/[id]` | SIWE | Owner metadata/visibility update |
| `POST` | `/api/strategies/definitions/[id]/fork` | SIWE | Fork a public definition (private copy) |
| `GET` | `/api/strategies/public/[slug]?window=30d` | public | Public/unlisted profile + metrics |
| `GET` | `/api/strategies/public/[slug]/export?format=csv\|pdf&window=30d` | public | Branded per-strategy report |

The P0 leaderboard API now also returns `definitionId`, `definitionSlug` and
`profileUrl` on each entry; the CSV export appends a `Profile URL` column.

## Public pages

- **`/leaderboard`** — server-rendered leaderboard from the P0 engine:
  - window tabs (`7d / 30d / 90d / 180d / all`) and sort pills
  - KPI cards (ranked count, top strategy, total listed net PnL, median MDD)
  - ranked table with paper/live and low-sample badges, unranked reasons,
    and links to each strategy profile
  - **Download CSV / Download PDF** buttons preserved across window/sort
  - methodology & risk-disclosure panel
  - empty and database-unavailable states are explicit; no invented numbers
- **`/strategy/[slug]`** — public strategy profile (missing/private/archived
  slugs return a real HTTP 404: middleware probes `HEAD /api/strategies/public/[slug]`
  before the streamed page renders, since the root layout has a loading boundary):
  - metadata, owner label, family/version/visibility, thesis
  - performance for the selected window (rank, mode, low-sample warning,
    ROI/MDD/Sharpe/win rate/profit factor/Calmar/confidence/score, equity source)
  - forked-from link, parameters table and tags
  - **Fork strategy** button (wallet + free SIWE signature; definition-only)
  - **CSV report / PDF report** downloads built from the same branded P0
    builders (`protocolbanks-strategy-<slug>-<window>-<date>.<csv|pdf>`)
  - honest "No active performance record yet" state for definitions without a
    tracked deployment (including fresh forks)
- **Strategy Lab** (`/strategies`, authenticated) — "My strategy definitions"
  panel: create a definition (name, summary, thesis, family, params JSON,
  visibility), change visibility inline, view public profile, see fork counts
  and fork provenance.
- Footer and sitemap include `/leaderboard`; unlisted strategy profiles emit
  `robots: noindex`.

## Tests

`lib/__tests__/strategy-definitions.test.ts` covers slug/URL rules, visibility,
ownership, archive/fork rules, fork draft cloning, parameter clamping,
owner-label privacy (no address leak), view shaping and single-strategy report
construction. P0 tests were updated for `definitionId` / `profileUrl` and the
CSV `Profile URL` column.

## Explicit non-goals for P1

- No strategy execution from definitions or forks, no automatic deployment, no
  order placement, no copy trading, no profit sharing, no Signal Board.
- No editing of parameters after creation (later versioned edit).
- No user-deployment performance on public profiles yet — performance is shown
  for seat-backed platform strategies through the P0 engine; forked/user
  definitions show metadata and an honest empty performance state.
- No marketplace fees or token mechanics.
