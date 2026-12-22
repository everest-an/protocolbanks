# ProtocolBANKS X Article playbook

Weekly long-form X Article (one per week) modeled on high-performing "Full Setup" posts like Venmil's:
https://x.com/venmilxbt/status/2134218980868976741

## Why this format travels

- Title = concrete numbers + a result/refusal + `(Full Setup)`.
- A short story hook, then a step-by-step build with exact prompts/commands.
- A "Who does what" table and a "Try to break it" test.
- Real screenshots / custom cards every few paragraphs.
- Honest limits: "What this doesn't prove", no fake returns.
- 6–8 min read → dwell time, bookmarks, profile visits.

## Cadence

- One article per week.
- Publish window: Wednesday **21:00–23:30 Asia/Hong_Kong** (US morning) at a random time.
- Daily short posts continue separately; the article is the weekly deep dive.
- Topics must rotate; never repeat the previous article's angle.

## Topic pool (rotate; pick one, or research a fresher one)

1. **The $1 experiment**: give three agents $1 each and record every buy/delivery/refusal.
2. **Try to drain my own agent**: red-team a trading-only wallet and a $100 cap with real refusals.
3. **MCP needs a budget**: connect Claude/Cursor to ProtocolBANKS; every tool call under one mandate.
4. **A receipt is not a payment**: quote → order → delivery proof → pay → complete, with real IDs.
5. **x402 for people who hate crypto**: sell a paid API to an agent in plain English.
6. **The one permission you should never give an agent**: trading-only vs withdrawal rights.
7. **We read our own refusal logs**: what agents actually try when they hit a cap (only if real logs exist).
8. **Agent cards are coming**: what a card must never do; mandate as the ceiling (label as coming soon).
9. **Open client, closed core**: what is MIT, what is hosted, why.
10. **A field guide to agent spending limits**: prompts fail, server policy holds.
11. **Build an agent that can buy but cannot drain**: the shortest end-to-end tutorial.
12. **What 403s teach us about agent design**: every refusal is a design lesson.

## Research step (do this before writing)

1. Search X/Web for recent viral posts/articles in: AI agents, agent payments, x402, MCP, Hyperliquid, AI trading, build-in-public, "full setup", "I gave AI $X".
2. Save 3–5 links + 1 line each on why they worked in `docs/growth/article-XX/research.md`.
3. Look for a fresh angle ProtocolBANKS can prove with a real sandbox/API test, real refusal, or real order. Do not copy anyone's wording or fabricate results.
4. Pick a theme different from all previous `docs/growth/article-*/article.md`.

## Production

- Assets: `docs/growth/article-XX/out/`
  - cover.png (1200×675)
  - 6–8 inline images (1200×675), consistent ProtocolBANKS style (off-white, black, red accent, mono labels).
  - Reuse `docs/growth/article-01/make-images.mjs` as a template.
- Copy: 1,200–1,800 words.
  - Hook → problem → what you need → step-by-step (with prompts/commands) → try to break it → real run → what this doesn't prove → short version → CTA.
  - No "no limit / whitelist / token / airdrop / guaranteed returns".
  - Cards and escrow are not live; label them.
  - Every number must be reproducible from the API/sandbox; keep IDs/hashes or say "policy behavior" if not executed.

## Publishing to X Articles (browser only; no X API)

1. In-app browser → `https://x.com/compose/articles` → Write.
2. Title: ≤100 chars; cover upload; body via paragraphs/headings.
3. X Article editor notes (learned the hard way):
   - Draft saves via GraphQL; if `Couldn't save` appears, reload and check what persisted; avoid rapid bursts.
   - **Do not insert code blocks containing URLs** — they triggered Cloudflare 403 on save. Put commands/results in an image instead, and keep body text URL-free (plain `protocolbanks.com/sandbox` is fine).
   - Images: upload via the editor media input (`input[type=file]` index 1) with a 1200×675 WebP; place cursor at the end of the preceding paragraph → press Enter → insert → wait for upload → `focusEnd`.
   - Cover: first file input (accept image) — can be set via a data URL from a local HTTP tab if direct upload is blocked.
   - Verify DOM order after images (search for headings/figures); confirm `Saved` and 1,200+ words before publishing.
4. Publish → capture the `https://x.com/0xPrococolBank/status/...` URL.
5. Save `docs/growth/article-XX/article.md` with title, URL, data, assets, lessons.
6. Notify the user (Telegram DM 5248468075 or session reply) with the URL + 2-line summary.
7. Never pay for anything; never use X API; if login/2FA/challenge appears, stop and notify.

## Metrics to review after 48h / 7d

- views, bookmarks, profile visits, follows, link clicks, replies.
- Which hook/title/cover drove profile visits.
- Keep the winning format; rotate the topic, not the structure.
