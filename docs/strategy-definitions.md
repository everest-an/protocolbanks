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

## P2 additions — versioned edits, paper deployment, directory, navigation

### Versioned edits

- `PATCH /api/strategies/definitions/[id]` now also accepts `family` and
  `params` (same three-family normalization). Changing **content** (`name`,
  `summary`, `thesis`, `tags`, `family`, `params`) bumps `version` and appends
  a row to `strategy_definition_revisions` (migration
  `scripts/058_strategy_definition_revisions_and_deployments.sql`).
- Visibility-only edits keep the version unchanged. Existing deployments keep
  the version/params snapshot they started with.
- `GET /api/strategies/definitions/[id]/revisions` returns the owner's revision
  history (newest first; `changed_by` is never returned). Existing definitions
  were backfilled with a revision row at their current version.
- StrategyDefinitionsPanel in Strategy Lab has an Edit dialog (name, summary,
  thesis, family, params JSON with "Use defaults") and shows `vN` + revision
  count.

### Paper deployment from a definition

- `POST /api/strategies/definitions/[id]/deploy` deploys one of the caller's
  active definitions to the **existing paper runtime** via
  `deployDefinitionStrategy()` in `lib/strategies/deployments.ts`:
  - Reuses the same `StrategyDeployment` ledger reset helper, paper account
    reset, agent invalidation, `TradeRecord.strategy_deployment_id` attribution
    and 15-minute paper cron as candidate deployments.
  - Only one active deployment per wallet (starting a new one ends the
    previous, exactly like candidate paper deployments). Live accounts are
    blocked with 409. No real orders and no auto-promotion to live.
  - A synthetic `StrategyCandidate` with `source_type = "definition"`,
    `status = "paper"`, `validation_status = "unvalidated"` provides provenance
    per definition version. Definition candidates are excluded from the shared
    discovery catalog and its counts, so private definitions never leak.
  - `StrategyDeployment` gains `definition_id` (FK, SetNull) and
    `definition_version`; `GET /api/strategies/deployments` returns
    `definitionId`, `definitionSlug`, `definitionName`, `definitionVersion`.
- StrategyDefinitionsPanel shows "Deploy to paper" / "Stop paper" and live
  paper metrics, and refreshes the existing Strategy Lab deployment card via
  `onDeploymentChange` (same `/api/strategies/deployments` state and stop
  endpoint). The existing Strategy Lab paper deployment card is unchanged
  apart from a "Definition vN" badge.

### Owner performance on profiles + public directory

- Public/unlisted owner definitions now show performance for their **latest
  deployment** using the same P0 metrics engine (paper snapshots only when the
  deployment is active; ended deployments fall back to their realized-trade
  curve). Entries are labelled `owner definition — not in the platform
  competition`, never ranked on the platform leaderboard, and never expose
  wallet addresses.
- Per-strategy CSV/PDF reports work for deployed owner definitions through the
  same branded builders.
- New **Strategy Directory** at `/strategy` (+ `GET /api/strategies/public`)
  lists active **public** owner definitions (private/unlisted never listed),
  with window tabs, thesis/summary, version, forks, paper metrics when
  deployed, and links to profiles. Platform seats remain on `/leaderboard`.
  `/strategy` is in the sitemap and footer; leaderboard links to it.

### Logged-in navigation cleanup

- `lib/products-config.ts` now exposes four shared `productSections` used by
  both the desktop sidebar and the mobile drawer:
  1. **Trading** — AI Trading, Strategy Lab, Leaderboard
  2. **Payments & Acquiring** — Payments, Batch Payments, Split Payments,
     Subscriptions, Receive, Contacts, Transactions, Swap / OTC, On/Off Ramp,
     SDK / Embed
  3. **AI & Agents** — Agent Commerce, Agent Fleet, Payment Agents, Agent
     Proposals, Agent API, MCP Server, Card
  4. **Finance & Account** — Finance, Analytics, Wallet, Settings

## P3 additions — discovery filters & revision restore

### Strategy directory discovery

- `/strategy` now has server-rendered **search** (`q` matches name, summary
  or thesis, case-insensitive, max 80 chars), **family** filter
  (`momentum | mean_reversion | funding_carry`) and **sort**
  (`recent` default, `performance` by risk-adjusted score / ROI with
  undeployed definitions last, `forks`, `name`).
- Window tabs preserve active filters; filtered empty states offer a clear
  action; counts show `shown of total public strategies`.
- `GET /api/strategies/public` accepts the same `window`, `q`, `family`,
  `sort`, `limit` params and returns `{ q, family, sort, total, items, ... }`.
- Only `public`, active, non-platform definitions remain listable; private and
  unlisted definitions are never matched by search/filter/sort.

### Version history & restore

- `POST /api/strategies/definitions/[id]/restore` (owner-only, SIWE) with
  `{ version }` restores an earlier content revision as a **new version**
  (`nextVersion = current + 1`, append-only revision row). Restoring an older
  version never rewrites history; restoring the current version is a no-op.
  Existing deployments keep their recorded `definition_version`.
- Strategy Lab's "My strategy definitions" panel has a **History** button that
  opens the revision list (version, timestamp, family, params) with a
  **Restore** action for older revisions.
- Public profile header now also shows the definition's revision count.
- Tests: `lib/__tests__/strategy-directory.test.ts` covers directory query
  parsing/clamping and all four sort modes.

## P4 additions — equity curve, monthly PnL & recent fills

- `buildPerformanceSeries()` in `lib/strategies/performance.ts` derives a
  chart-ready series from the **same** normalized trades + equity precedence as
  `computePerformance()` (account snapshots → realized-trade curve → none). It
  returns downsampled points (bounded `maxPoints`), UTC monthly realized PnL
  with trade counts, starting/ending/min/max equity and the equity source.
- `PublicStrategyProfile` now includes `series` (or `null` when undeployed) and
  `recentTrades`: the latest 12 fills for the tracked deployment, projected via
  `mapRecentTrades()` (no ids, deployment ids or wallet addresses; open trades
  have null exit/PnL; reasons truncated). Exposed by
  `GET /api/strategies/public/[slug]` and the public profile page.
- Profile page renders server-side SVG/HTML charts
  (`components/performance-series-charts.tsx`):
  - **equity curve** with starting-equity dashed baseline, min/max padded axis
    and source label; window tabs re-render the curve for that window.
  - **monthly realized PnL** bars (green/red around zero) with trade counts.
  - **recent fills** table with opened time, market/side, size, entry/exit,
    net PnL, fees, status and signal reason; paper fills are explicitly labelled
    simulated and live fills real.
- Honest empty states when no snapshots/trades exist or the window has < 2
  points. Charts are pure functions of the performance engine and add no
  client-side JS or chart dependency.
- Tests: `lib/__tests__/strategy-curve.test.ts` covers series downsampling,
  source precedence, monthly aggregation, empty series and recent-trade
  projection/privacy.

## Explicit non-goals for P4

- No new execution, order routing, ledger or real-money changes; charts only
  read the existing paper/live-tracked records.
- No client-side polling or real-time streaming; profile data refreshes on
  request (dynamic server render).
- No trade-level detail pages or copy-trading from the fills table.

## Explicit non-goals for P3

- No restoring a deployment to an older definition version from this UI; the
  owner deploys the restored version explicitly via "Deploy to paper".
- No public editing/restore; revision history remains owner-only.
- No marketplace fees, token mechanics, copy trading or real-money execution.

## Explicit non-goals for P2

- No real-money/live execution from definitions or forks, no automatic
  promotion to shadow/live, no order-placement changes, no copy trading, no
  profit sharing, no Signal Board.
- No deletion/archiving UI for definitions, no restoring old revisions to a
  deployment (revisions are audit history only).
- Forked definitions never execute on their own: the owner must explicitly
  click "Deploy to paper" on their own copy.
- No marketplace fees or token mechanics.
