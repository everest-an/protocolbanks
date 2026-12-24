# ProtocolBANKS social cards

Local, reproducible cards for X / Discord / Telegram. No external design tool.

## Render

```bash
cd docs/growth/pb-card

# one 1200x675 card
node render.mjs \
  --eyebrow "THE MANDATE LAYER" \
  --title 'The model asked for <span class="mark">$5,000</span>.<br>The server said <span class="red">no</span>.' \
  --sub "One key. Server-enforced caps. The money never moved." \
  --out out/403.png

# the standard set
node render-batch.mjs

# 1500x500 X banner
node render-banner.mjs
```

`render.mjs` allows inline markup in `--title` and `--code` (`<span class="mark">`, `<span class="red">`, `<span class="err">`, `<span class="ok">`, `<span class="dim">`). `--sub` and `--foot` are escaped.

## Assets in `out/`

| File | Use |
|---|---|
| `403.png` | the core hook: $5,000 request vs $100 cap |
| `commerce.png` | payment vs commerce order |
| `trading-only.png` | trade yes, withdraw no |
| `delivery-proof.png` | order-bound receipt |
| `audit.png` | every call has a receipt |
| `x-banner-1500.png` | X profile banner (live) |
| `x-banner.png` | 2x archive |

## Rules

- Real logo only (`public/logo.png` + `public/logo-text-black.png`); see `../IMAGE_STYLE_GUIDE.md`.
- Do not put a number on a card that you cannot reproduce from the API.
- Do not say cards or escrow are live.
- Do not use “no limit”, “whitelist”, token or airdrop language.
- Keep the footer honest: `no wallet · real API` / `cards coming soon`.
