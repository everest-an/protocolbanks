# Strategy Lab Daily generator

See `docs/strategy-daily.md` for the product overview, data rules and insight
logic. This folder holds the local assets/post generator:

```powershell
$env:NODE_USE_ENV_PROXY="1"; $env:HTTPS_PROXY="http://127.0.0.1:9674"; $env:HTTP_PROXY="http://127.0.0.1:9674"
node docs\growth\strategy-daily\generate.mjs
```

Outputs in `out/` (gitignored):

- `daily-<YYYY-MM-DD>.json` — brief + `social.postText` / `social.replyText`
- `whale-board-<YYYY-MM-DD>.png` — 1200×675 @2x whale watch card
- `strategy-board-<YYYY-MM-DD>.png` — 1200×675 @2x paper league card
- `posted-state.json` — appended by the daily X automation after posting
