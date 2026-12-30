# TradeFi paper stack — deployment & launch runbook

TradeFi V0.3 is **paper-only**: no real funds, no mainnet settlement, no token.
Run these steps against the direct PostgreSQL URL (`DIRECT_DATABASE_URL` /
dedicated `TRADEFI_DATABASE_URL`), never the Prisma Accelerate
`prisma+postgres://` URL.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DIRECT_DATABASE_URL` or `TRADEFI_DATABASE_URL` | yes | Direct `postgres://` connection for TradeFi raw SQL (`db.ts` skips `prisma+postgres://`) |
| `CRON_SECRET` | yes | Protects `/api/cron/tradefi-market-tick` and other cron routes |
| `TRADEFI_OPS_USERS` | optional | Comma-separated session user IDs allowed to close statement periods / record reversals; unset = all ops writes denied |
| `TRADEFI_CHANNEL_WHITELIST` | optional | Comma-separated channel refs allowed at follow confirmation; unset = only `null` allowed |
| `TRADEFI_HL_FEED_URL` | optional | Override Hyperliquid read-only info endpoint for market ticks |
| `SIM_CLAIM_NETWORK` / `SIM_CLAIM_CONTRACT` | optional | Claim preview labels only; never signs or sends transactions |

## 1. Apply SQL migrations

Production database on Prisma Postgres runs as a restricted superuser that
cannot `GRANT`/`REVOKE`; the migration files therefore omit ACL statements.
New schemas (`tradefi_budget`, `paper_sim`, `paper_ledger`, `tradefi_statement`)
have no `PUBLIC` usage, so default function `EXECUTE` is not reachable by
`PUBLIC`; runtime connects as the schema owner/trusted service role.

```bash
# from repo root, using a direct postgres:// URL
DIRECT_DATABASE_URL='postgres://...' node scripts/apply-tradefi-migrations.mjs --check
DIRECT_DATABASE_URL='postgres://...' node scripts/apply-tradefi-migrations.mjs
```

Order (16 files): `tradefi-b1`, `tradefi-budget`, `tradefi-bugA-release`,
`tradefi-r2-channel`, `tradefi-follows`, `tradefi-signals`,
`paper-ledger-b3`, `paper-fee-entry`, `paper-http-entry`,
`paper-reconciliation`, `paper-sim-market`, `paper-journal-valuation`,
`tradefi-chain-txs`, `tradefi-r4-reversals`, `tradefi-statement`,
`tradefi-h1-feed-status`.

Do **not** apply `scripts/tradefi-paper-execution.sql`: it intentionally raises
`PAPER_EXECUTION_UNSAFE_DRAFT` and is not part of the runtime.

## 2. Runtime behaviour

- Market ticks: Vercel cron `/api/cron/tradefi-market-tick` every minute fetches
  the public Hyperliquid BTC `midPx`/`markPx` and inserts `paper_sim.market_ticks`
  + quote; failure marks `paper_sim.feed_status` degraded and returns 503
  without inventing a price.
- Paper budget: the first `POST /api/tradefi/v1/follows/preview` for an
  authenticated session auto-provisions a one-time `1000.000000 USDT` paper
  account (`tradefi_budget.accounts`); there is no top-up or withdrawal path.
- Author onboarding: `POST /api/tradefi/v1/strategies` with
  `signalSourceId: "auto"` creates the author's own verified paper signal source
  (`paper:<userId>`); explicit source IDs still require an existing verified
  source owned by the author. `GET /api/tradefi/v1/strategies/mine` lists the
  author's own drafts/published strategies.
- TRON read-only card: `GET /api/tradefi/v1/wallet/tron` returns
  `409 WALLET_UNBOUND` until a verified read-only binding exists; it never
  fabricates balances or signs transactions.

## 3. Launch smoke checks

```bash
curl -s https://www.protocolbanks.com/api/tradefi/v1/strategies?kind=rules
# -> 200 { data: { items: [], nextCursor: null }, mode: "paper", ... }

curl -s https://www.protocolbanks.com/api/tradefi/v1/portfolio
# -> 401 UNAUTHENTICATED

curl -s -H "Authorization: Bearer $CRON_SECRET" \
  https://www.protocolbanks.com/api/cron/tradefi-market-tick
# -> 200 { ok: true, coin: "BTC", ... }
```

Never claim live trading, real funds, cards/escrow availability, token/airdrop,
or guaranteed returns for this surface.
