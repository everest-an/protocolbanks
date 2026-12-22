# Community status — 2026-12-22

What is actually live, what changed, and what still blocks distribution.

## X / Twitter

- Handle: [@0xPrococolBank](https://x.com/0xPrococolBank) (typo is the live handle)
- Name: **ProtocolBANKS**
- Bio: “The control plane for agent commerce. One key. Server-enforced caps. Agents buy, sell, pay, trade — never drain the account. x402 · MCP · Hyperliquid.”
- Location: Hong Kong
- URL: https://www.protocolbanks.com/sandbox
- Banner: updated to `docs/growth/pb-card/out/x-banner-1500.png`
- Avatar: ProtocolBANKS mark (unchanged)
- Launch video pinned: https://x.com/0xPrococolBank/status/2135074809998610701
- Article 01 published 2026-12-22: https://x.com/0xPrococolBank/status/2135134398114882018
- Builders Hub launch post (with card) 2026-12-22: https://x.com/0xPrococolBank/status/2135139956322619877
  - Card: `docs/growth/pb-card/out/builders-hub.png` (rendered by `docs/growth/pb-card/make-hub-card.mjs`)
- **Blocked:** X API returns `402 credits depleted` on `POST /2/tweets`. Profile updates work; publishing does not.
- **Actual posting path:** in-app browser automation only (logged in as ProtocolBANKS; no X API).
- Top up (optional): https://console.x.com — $0.015 per original post, $0.20 with a URL. $5 is enough to start.
- Recommended: rename to `@0xProtocolBank` while the account is small. See `docs/growth/x-handle-rename.md`.

### X automations (browser-only; no API)

| Job | Schedule (HK) | Notes |
|---|---|---|
| Daily post | Random 09:05–11:20, planned 00:05 | `x-daily-content.mjs` picks pillar + text; browser fills composer. |
| Engagement | Mon/Wed/Fri/Sun random 14:30–17:30 | Max 1 repost; 1 reply draft to TG DM for approval. No auto-like/follow/DM. |
| Weekly Article | Wed 21:00–23:30, planned Mon 00:10 | Research 3–5 viral posts, new topic, 1,200–1,800 words + 7–8 images. See `docs/growth/x-article-playbook.md`. |
| Daily quest + X raid | 11:45 daily | Posts daily quest to Discord `#quests` + Telegram; includes latest X post URL when available. |
| Weekly Community Picks | Fri 18:00 | Reviews real `#showcase` / `#refusal-board` / `#koc` posts; posts only if real submissions exist; never invents picks. |

### X outreach — 2026-12-23

- Sent **9 personalized replies** to real agent / x402 / MCP builders: 8 targeted sandbox invites + 1 discussion reply. No X API; no auto-likes/follows/DMs.
- Target accounts: @Chainterval, @brennanzambo, @Leewayicu, @CryptoDataAPI69, @the1024th, @Moneypaiger, @SealCove_, @TheInsumerModel, @hevn_finance.
- Full reply URLs and texts: `docs/growth/outbound/outreach-log-2026-12-23.md`.
- Invite path: sandbox (`?ref=x-<handle>`) → 2 keys + $1 quote → real 403 → Discord `#showcase` / `#refusal-board`.
- **X DMs blocked:** new X Chat requires setting an E2E passcode; no passcode was created silently. Public replies used instead.
- Production `/builders` briefly reverted to 404 by a main-branch deploy on 2026-12-23; re-promoted `dpl_52Q9xeHaWGBQyina1DZztudVkGXg` and verified 200 again. Growth work still needs to land in `main` to survive future git-triggered deploys.

## Discord

- Server: **ProtocolBANKS** · guild `1042084125315715092`
- Invite: https://discord.gg/aBeZEsfXkH
- Members: 12 · 1 online
- Bot: `ProtocolBank` (administrator) — token lives in `tg-discord-bridge/.env`; never commit or print it.

### Structure (live)

```
START HERE
  start-here        pinned welcome + links + roles (updated 12-22)
  rules             pinned community rules (anti-farming added)
  links             pinned official links + Builders Hub anchors
  changelog         what shipped / what broke
  announcements     pinned launch post + card + Builders Hub launch

GROW (new 12-22)
  quests            pinned Questboard · Season 1; daily quest + X raid posted here
  koc               pinned The Builder Path (KOC) + Weekly Community Picks

BUILD
  sandbox           sandbox help
  general           agent commerce / x402 / MCP / Hyperliquid
  events            Build Hours and Demo Days
  api-support       support; never post a key
  mandate-lab       policy design
  agent-commerce    services, quotes, orders, proof
  x402              sellers, facilitators, paid APIs
  trading-guardrails
  showcase          pinned “show what you built”
  refusal-board     pinned “the best demo is a 403”

PARTNERS
  venture-partners
  ecosystem-partners

Team Chat (private)
  existing team channels
```

### Roles

- `Builder` — created sandbox keys
- `Shipper` — first order or real call
- `Refuser` — posted a real 403 in `#refusal-board` (new 12-22)
- `Founding Builder` — featured build
- `KOC` — Builder Path contributor: threads, tutorials, videos, real use cases (new 12-22)
- `Partner` — design / ecosystem partner

### Messages

- `start-here` pinned: welcome, sandbox, Builders Hub, `#quests`, `#koc`, rules, role ladder.
- `announcements` pinned: launch card + video + **Builders Hub is live** (2026-12-22).
- `links` pinned: official links + Builders Hub / Questboard / KOC anchors.
- `quests` pinned: **Questboard · Season 1** — newbie quests, daily quests, how to claim, no-token/no-farming rules.
- `koc` pinned: **The Builder Path (KOC)** — 3 tiers, Weekly Community Picks, rules, no token/cash guarantee.
- `showcase`, `refusal-board` pinned guides updated to mention Friday Weekly Picks.
- `rules` pinned updated with anti-farming / human-only X raid rule.
- `start-here`, `rules`, `links`, `announcements` are read-only for `@everyone`; `#quests` and `#koc` accept posts.
- Daily quest posted 2026-12-22: Discord message `1584695606167732285`, Telegram message `294`.
- Apply script: `.private/apply-community-hub.mjs` (idempotent). Daily script: `.private/post-daily-quest.mjs` (`--dry-run` supported).

## Telegram

- Group: [@protocolbanks](https://t.me/protocolbanks) · supergroup `-1003720412874`
- Title: **ProtocolBANKS**
- Description: “The control plane for agent commerce. One key, server-enforced caps. Sandbox: protocolbanks.com/sandbox · Builders Hub (quests + KOC): protocolbanks.com/builders · Discord: discord.gg/aBeZEsfXkH”
- Pinned: ProtocolBANKS intro (message id `158`) updated 2026-12-22 with Builders Hub, Questboard and KOC links.
- Builders Hub · Season 1 posted 2026-12-22 (message id `293`).
- Daily quest posts go to the group (first one: message id `294`, 2026-12-22).
- Launch card posted (message id 162)
- Bot: `@Gavis0bot` (administrator: pin, change info, invite, delete)
- Second bot: `@ProtocolTraderBot` is a member but not an admin; it is only in Everest’s DM.

## Website

- New page: `/builders` — Agent Mandate Challenge + Builders Hub.
  - Four tracks: commerce, x402, trading guardrails, MCP.
  - How to enter, rewards, refusal board, rules, FAQ.
  - **Builders Hub (added 2026-12-22):**
    - `#quests` — Questboard Season 1: newbie quests, daily quests, how to claim, points are reputation only (no token/airdrop/cash value/passive income).
    - `#ladder` — Builder Ladder: Builder → Shipper → Refuser → Founding Builder.
    - `#streak` — 21-Day Builder Streak: 7 monthly Mandate Badges (Jan–Jul 2027; 3+ useful Discord messages/day, 21 days/month, manual spot-check).
    - `#koc` — The Builder Path (KOC): 3 tiers, Weekly Community Picks, 4 rules, no token/cash guarantee.
    - Community cards for Discord, Telegram and X.
  - Linked from the footer “Builder Challenge” and the landing page.
  - Added to `sitemap.ts`; event `builders_view`.
- Contact page now lists X, Discord, Telegram and GitHub.
- README and SUPPORT link to `/builders`.
- Live: https://www.protocolbanks.com/builders (verified 200 on 2026-12-22; deployment `dpl_52Q9xeHaWGBQyina1DZztudVkGXg` promoted to production; anchors `#quests`, `#ladder`, `#streak`, `#koc` verified in browser; mobile overflow 0).

## Assets

- `docs/growth/pb-card/out/403.png` — core hook
- `commerce.png`, `trading-only.png`, `delivery-proof.png`, `audit.png`
- `builders-hub.png` — Builders Hub launch card (1200×675)
- `x-banner-1500.png`
- `docs/growth/protocolbank-30-day-calendar.md` — 30 days of copy
- `docs/growth/PROTOCOLBANK_NEOSOUL_PLAYBOOK.md` — strategy and operating manual

## Blockers

| Blocker | Owner | Fix |
|---|---|---|
| X API credits depleted | Everest | Buy credits at https://console.x.com ($5 is enough) |
| X handle is a typo | Everest | Rename to `@0xProtocolBank` in X settings; then update links |
| No founder X account | Everest | Create a personal account; brand alone is slow to grow |
| Content cadence | Everest + agent | Use the 30-day calendar; post daily; reply manually |
| No real builder submissions yet | Growth | Seed 10 builders; run the first Build Hour |

## Operating rule

Do not buy followers, do not automate replies/likes/follows, do not post token/airdrop/no-limit claims. The product’s differentiator is a **server-enforced refusal**; the content should show it.
