# Strategy Lab Daily — whale watch & paper league

A server-computed daily read that combines two Strategy Lab datasets:

1. **Whale watch** — the latest two snapshots for the curated (seed) public
   Hyperliquid accounts in `TrackedTrader` / `TraderSnapshot`
   (captured daily by `/api/cron/strategy-trader-watch`).
2. **Paper league** — the platform competition seats through the existing P0
   leaderboard engine (`getStrategyLeaderboard`, default `30d` window).

It powers the public page `/strategy/daily`, the JSON endpoint
`GET /api/strategies/insights/daily?window=30d`, and the daily X chart/post
generator under `docs/growth/strategy-daily/`.

## Implementation

| File | Role |
|---|---|
| `lib/strategies/insights.ts` | Pure brief builder + DB assembly (`getStrategyLabDaily`) |
| `lib/__tests__/strategy-insights.test.ts` | Aggregates, privacy, insight and social-copy tests |
| `app/api/strategies/insights/daily/route.ts` | Public read-only JSON brief |
| `app/strategy/daily/page.tsx` | Public daily read (whale bars, paper league table, observations, methodology) |
| `docs/growth/strategy-daily/generate.mjs` | Fetches the brief, writes `out/daily-<date>.json`, renders ONE branded 1200×1500 (4:5) UI card |
| `docs/growth/strategy-daily/charts.mjs` | Single-card HTML template mirroring the `/strategy/daily` page UI (two stacked sections, no overlap) |

`middleware.ts` skips the `/strategy/[slug]` definition probe for the static
`daily` slug, so `/strategy/daily` is served by its own page while missing/
private profile slugs still return a real 404.

## Data & privacy rules

- Only `TrackedTrader.source = "seed"` and `active = true` accounts are
  included; user-added trackers never appear on the public daily page/API.
- Public brief, page, API and images never include full wallet addresses:
  rows carry `shortAddress` (`0x7fda…17d1`), labels and aggregate metrics only.
- Whale styles/confidence are inferred from public fills, not intent. Every
  output carries the explicit disclaimer: not copy trading, not investment
  advice, past performance does not guarantee future results.
- Paper league results are labelled `paper`, computed from closed
  `TradeRecord` rows already net of fees and funding. Unranked seats keep their
  reason (fallback baseline or fewer than 5 closed trades).
- No price predictions, no yield/return promises, no token/airdrop claims.

## Insight generation

Deterministic (no LLM, no invented numbers). Examples of rules:

- **Whales**: top-2 equity concentration share, count of tracked accounts at
  $0, "phantom PnL" (a withdrawn account still showing a large 30d PnL with $0
  equity), busiest book vs negative PnL, largest book with delta vs prior
  snapshot.
- **Paper league**: top rankable seat (ROI, closed trades, max drawdown, win
  rate), rankable vs total seats with zero-trade/fallback explanation, win-rate
  vs net ROI caveat, ranked ROI dispersion, total fees vs net PnL and sample
  confidence range.
- **Social copy**: `social.postText` is deterministic and guaranteed ≤280
  characters with no URL and **at least one relevant hashtag** (currently
  `#StrategyLab #AIAgents`); `social.replyText` carries the link to
  `/strategy/daily` for a self-reply after posting.

## Daily generator (images + X post copy)

```powershell
$env:NODE_USE_ENV_PROXY="1"; $env:HTTPS_PROXY="http://127.0.0.1:9674"; $env:HTTP_PROXY="http://127.0.0.1:9674"
cd "E:\Protocol Bank"
node docs\growth\strategy-daily\generate.mjs
```

Outputs (under `docs/growth/strategy-daily/out/`, gitignored):

- `daily-<YYYY-MM-DD>.json` — the exact brief returned by the API (includes
  `social.postText` with hashtags, `social.replyText`, `social.altText`).
- `strategy-daily-<YYYY-MM-DD>.png` — ONE 1200×1500 (4:5) @2x card using the
  `/strategy/daily` page UI: header + stacked Whale Watch (equity bars, 3
  observations) and Paper League (ranked table, 3 observations) sections with
  clear spacing, no overlapping elements, ProtocolBANKS logo/wordmark and
  `protocolbanks.com/strategy/daily` footer. One image per post so X displays
  the whole card without multi-image cropping/overlays.

`generate.mjs` renders local HTML with Playwright + system Chrome
(`--no-proxy-server`), embeds the ProtocolBANKS logo mark/wordmark as base64,
and sets temp dirs under the repo `.private/tmp` so a full C: drive does not
break rendering.

### Scheduled X post

The automation `PB Strategy Lab Daily (18:40 HK)` runs daily at **18:40
Asia/Hong_Kong** (after the 13:15 HKT whale snapshot cron and after the
morning text post): it runs `generate.mjs`, checks
`out/posted-state.json` for today's date, posts `social.postText` (hashtags
required) with the SINGLE `strategy-daily-<date>.png` image via the in-app
browser as ProtocolBANKS @0xPrococolBank (no X API), adds a self-reply with
`social.replyText`, and appends the result to `out/posted-state.json`. If
login/2FA/challenge appears it stops and notifies the owner.
