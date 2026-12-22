# Protocol Bank — post & article image style guide

**Mandatory for every future X post image, article cover, inline article figure,
and banner.** Last updated: 2026-12-22.

## 1. Real logo — always

Use the shipped brand assets. Never invent a "PB" square, retype the wordmark, or
recolour the mark.

| Asset | Path | Use |
|---|---|---|
| Ring mark | `public/logo.png` | Light and dark backgrounds |
| Wordmark (dark) | `public/logo-text-black.png` | Light backgrounds |
| Wordmark (light) | `public/logo-text-white.png` | Dark backgrounds |
| App icon | `public/icon-512x512.png` | Square avatar / favicon-style tiles |

Header lockup: mark `27px` + wordmark `21px`, `11px` gap (card template:
mark `30px` + wordmark `23px`, `12px` gap). Embed as base64 data URI in
generated HTML, not as a remote URL.

## 2. UI palette

The editorial / marketing surface (from `components/landing-page.tsx`) uses a
warm paper + ink system. The product app also has a dark theme.

### Light / editorial (default for X + articles)

| Token | Hex | Role |
|---|---|---|
| Paper | `#F7F6F3` | Page background |
| Ink | `#111111` | Headlines, terminal background, hard borders |
| Surface | `#FFFFFF` | Panels, cards |
| Hairline | `#E4E2DD` | Rules, card borders, table dividers |
| Frame | `#D8D5CE` | Outer frame (optional) |
| Muted | `#6F6B64` | Monospace eyebrows, labels, captions |
| Body | `#4A4742` | Sub-headline / body copy |
| Confirm green | `#1F7A4D` | 200 / success / live |
| Warning amber | `#8A6116` | 403 / policy refusals |
| Refusal red | `#B42318` | Big alert accents only |
| Terminal green | `#8BE0B0` | Success lines on dark |
| Terminal red | `#FF8B7E` | Error lines on dark |
| Terminal dim | `rgba(255,255,255,.45)` | Labels on dark |

### Dark product surface (use when showing app UI / terminal-heavy layouts)

| Token | Value | Role |
|---|---|---|
| Background | `#0A0A0A` | App dark bg (`oklch(0.05 0 0)`) |
| Card | `#111111` | Panels |
| Border | `#262626`-ish | Hairlines |
| Text | `#EDEDED` | Primary text |
| Primary | `#6B5BFF` (approx `oklch(0.59 0.18 252)`) | Rare accent, focus ring |

Do not introduce unrelated neon palettes, purple gradients, glassmorphism or
stock AI blue. If a chart needs series colours, use the chart tokens
(`#6B5BFF`, emerald, amber, violet, red) sparingly.

## 3. Typography

- Headlines / body: **Aeonik** (`docs/growth/motion/ai-trading-milestone/assets/Aeonik-Bold.otf`),
  embedded with `@font-face` as base64.
- Labels, eyebrows, terminal, numbers: **JetBrains Mono** (or `Cascadia Code` /
  `Consolas` fallback). Uppercase eyebrows with `0.12em–0.16em` tracking.
- Headline tracking roughly `-0.04em`; keep numbers tabular.

## 4. Visual language — geek / editorial

- 1px hairline frame inset `18–22px`, faint graph-paper grid masked toward the
  content, generous whitespace.
- Terminal / log windows (`#111` bg, rounded `12px`, traffic-light dots, mono
  log lines) for API calls, refusals, receipts.
- Receipt / ticket / table layouts for policy, limits, who-does-what.
- Big bold statement on the left, evidence (terminal/UI) on the right.
- Labels in brackets: `[ agent commerce ]`, `[ live ]`, `[ 403 ]`.
- Keep text short and concrete: endpoints, caps, hashes, status codes.

## 5. Prefer real UI

1. Capture the real site with Playwright (`page.screenshot`) from
   `protocolbanks.com` / production-like preview, not hand-drawn fake screens.
2. Crop the relevant panel and optionally wrap it in a minimal browser chrome
   frame. Do not alter the UI copy.
3. Redact real API keys (`pb_…`), private balances and personal data. Use
   sandbox keys when possible.
4. If a screenshot cannot be used, build a terminal/mock that reproduces the
   **actual** response (copy real status codes and message strings from
   `lib/agent/policy.ts`, routes or tests).
5. Label simulated / paper data as simulated; never imply live trading edge.

## 6. Output specs

| Deliverable | Size | Export |
|---|---|---|
| X / article cover + inline cards | `1200×675` CSS px @2x | PNG + WebP (`quality: 90`) |
| X banner | `1500×500` | PNG |
| Article inline numbering | `cover` + 7 figures | match `article-01/out` naming |

## 7. Reusable templates

- `docs/growth/article-01/make-images.mjs` — full article figure set (uses
  Aeonik, real logo, 2x PNG; convert to WebP with `sharp`).
- `docs/growth/pb-card/render.mjs` / `render-batch.mjs` — single or batch social
  cards from `pb-card/card.html`.
- `docs/growth/pb-card/render-banner.mjs` — X banner from `banner.html`.

## 8. Pre-publish checklist

- [ ] Real ring mark + wordmark present, correct light/dark variant
- [ ] Palette matches the table above (paper `#F7F6F3` / ink `#111` or dark theme)
- [ ] Aeonik + mono labels; no fake "PB" mark or "ProtocolBANKS" text logo
- [ ] Real UI screenshot or exact real API response; no invented endpoints
- [ ] Keys / personal data redacted
- [ ] 1200×675 @2x PNG + WebP exported
- [ ] Simulated data labelled as simulated; no live-edge claims
