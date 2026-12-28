# Strategy Lab Daily generator

See `docs/strategy-daily.md` for the product overview, data rules and insight
logic. This folder holds the local assets/post generator:

```powershell
$env:NODE_USE_ENV_PROXY="1"; $env:HTTPS_PROXY="http://127.0.0.1:9674"; $env:HTTP_PROXY="http://127.0.0.1:9674"
node docs\growth\strategy-daily\generate.mjs
```

Outputs in `out/` (gitignored):

- `daily-<YYYY-MM-DD>.json` — brief + `social.postText` (required hashtags) / `social.replyText`
- `strategy-daily-<YYYY-MM-DD>.png` — ONE 1200×1500 (4:5) @2x card in the site UI style; attached as the single image per post so X does not crop or overlay multiple images
- `posted-state.json` — appended by the daily X automation after posting
