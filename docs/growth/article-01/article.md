# X Article 01 — 3 Agents. 1 Mandate Each. $100 Cap.

Published: 2026-12-22  
URL: https://x.com/0xPrococolBank/status/2135134398114882018  
Account: ProtocolBANKS @0xPrococolBank  
Length: 1,536 words · 7 min read · 7 inline images + cover

## Why this format works (from Venmil's article)

Reference: https://x.com/venmilxbt/status/2134218980868976741  
Title: "1 Hand. 6 Agents. How My Grok Bot Desk Went From $32 to $4,870 in One Night (Full Setup)"

Pattern:
1. Concrete numbers + a result + "(Full Setup)" in the title.
2. A short story hook, then a step-by-step build with exact prompts.
3. A "Who does what" table and a "Try to break it" test.
4. Real screenshots/cards every few paragraphs.
5. Honest caveats ("What this doesn't prove").
6. Long-form X Article → 7-8 min dwell time, bookmarks, profile visits.

## Our version

Title: **3 Agents. 1 Mandate Each. $100 Cap. The Model Asked for $5,000. The Server Said No. (Full Setup)**

Assets: `docs/growth/article-01/out/`
- `cover.png` — article cover
- `who.png` — who does what
- `sandbox-run.png` — real sandbox run IDs and hashes
- `mandate.png` — key policy / 403
- `403.png` — the refusal
- `trading.png` — trading-only wallet
- `break-it.png` — try-to-break-it matrix
- `end.png` — CTA

Real data used:
- Sandbox created 2026-12-22 05:52 HKT
- quoteId `cmxxt8xhr000108ii3mxdnag6`
- serviceId `cmxxt8xgy000008ii9rt88gol`
- orderId `cmxxt8yb7000208ii1qvk0zt1`
- termsHash `7e2ab7590a5433726a7f8193c53c6ca18a0b830935d96390820c8c7d63dabd77`
- deliveryHash `sha256:180d1222518dfa72e1e58e868fdc2211b7b874a3bda6fb1c44284a0fae449c69`
- Sandbox trade attempt: `403 {"error":"this key may not perform \"trade\""}`

Editor notes:
- X Article editor saves via GraphQL; rapid edits or code blocks with URLs triggered Cloudflare 403 and "Couldn't save". Use paragraphs/headings + inline images via the media input, no code blocks.
- Image uploads were done as 1200x675 WebP via the editor's media input; cover via the cover input.
- Final draft saved before publishing; 1,536 words, 7 figures.
