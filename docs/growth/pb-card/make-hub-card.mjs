import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { chromium } from "playwright"

const DIR = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.join(DIR, "out")
const PUBLIC = path.resolve(DIR, "../../../public")
fs.mkdirSync(OUT, { recursive: true })

const dataUri = (file, mime = "image/png") =>
  `data:${mime};base64,${fs.readFileSync(path.join(PUBLIC, file)).toString("base64")}`
const LOGO_MARK = dataUri("logo.png")
const LOGO_TEXT_DARK = dataUri("logo-text-black.png")
const AEONIK_BOLD = `data:font/otf;base64,${fs
  .readFileSync(path.resolve(DIR, "../motion/ai-trading-milestone/assets/Aeonik-Bold.otf"))
  .toString("base64")}`

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:'Aeonik';src:url(${AEONIK_BOLD}) format('opentype');font-weight:700 900;font-style:normal;font-display:block}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1200px;height:675px;overflow:hidden}
body{font-family:'Aeonik',-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;background:#F7F6F3;color:#111;position:relative}
.grid{position:absolute;inset:0;background-image:linear-gradient(rgba(17,17,17,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(17,17,17,.045) 1px,transparent 1px);background-size:44px 44px;-webkit-mask-image:radial-gradient(circle at 28% 35%,#000 18%,transparent 78%)}
.frame{position:absolute;inset:18px;border:1px solid #D8D5CE}
.wrap{position:relative;height:100%;padding:40px 50px 34px;display:flex;flex-direction:column;justify-content:space-between}
.top{display:flex;align-items:center;justify-content:space-between}
.brand{display:flex;align-items:center;gap:11px}
.brand .logo-mark{height:27px;width:27px;object-fit:contain;display:block}
.brand .logo-word{height:21px;width:auto;object-fit:contain;display:block}
.kicker{font-family:'Cascadia Code',Consolas,monospace;font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:#6F6B64}
.eyebrow{font-family:'Cascadia Code',Consolas,monospace;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#6F6B64;margin-bottom:12px}
h1{font-size:66px;line-height:.98;font-weight:800;letter-spacing:-.055em}
h1 .red{color:#B42318}
.sub{margin-top:18px;font-size:17px;line-height:1.45;color:#4A4742;max-width:560px}
.row{display:flex;flex-wrap:wrap;gap:9px;margin-top:18px}
.chip{font-family:'Cascadia Code',Consolas,monospace;font-size:10px;letter-spacing:.06em;text-transform:uppercase;border:1px solid #D8D5CE;border-radius:999px;padding:6px 10px;color:#4A4742;background:rgba(255,255,255,.55)}
.main{display:grid;grid-template-columns:1.05fr .95fr;gap:34px;align-items:center;margin-top:-10px}
.terminal{background:#111;color:#F7F6F3;border-radius:12px;border:1px solid #111;box-shadow:0 20px 44px rgba(17,17,17,.16);overflow:hidden}
.tbar{display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border-bottom:1px solid rgba(255,255,255,.12)}
.dots{display:flex;gap:5px}.dots i{width:7px;height:7px;border-radius:50%;background:rgba(255,255,255,.22);display:block}.dots i:first-child{background:#B42318}
.tname{font-family:'Cascadia Code',Consolas,monospace;font-size:9px;letter-spacing:.12em;text-transform:uppercase;color:rgba(255,255,255,.5)}
pre{padding:20px 20px 22px;font-family:'Cascadia Code',Consolas,monospace;font-size:12.5px;line-height:1.9;white-space:pre-wrap}
pre .dim{color:rgba(255,255,255,.42)}
pre .ok{color:#8BE0B0}
pre .err{color:#FF8B7E}
pre .amber{color:#FFD28A}
.foot{display:flex;align-items:flex-end;justify-content:space-between}
.url{font-family:'Cascadia Code',Consolas,monospace;font-size:13px;font-weight:700}
.note{font-family:'Cascadia Code',Consolas,monospace;font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:#6F6B64;line-height:1.6;text-align:right}
</style></head><body>
<div class="grid"></div><div class="frame"></div>
<div class="wrap">
  <div class="top">
    <div class="brand"><img class="logo-mark" src="${LOGO_MARK}" alt="ProtocolBANKS"><img class="logo-word" src="${LOGO_TEXT_DARK}" alt="ProtocolBANKS"></div>
    <div class="kicker">[ builders hub · season 1 ]</div>
  </div>
  <div class="main">
    <div>
      <div class="eyebrow">QUESTS · LADDER · STREAK · BUILDER PATH</div>
      <h1>Do the work.<br>Earn reputation,<br><span class="red">not a token.</span></h1>
      <div class="sub">Quests, a role ladder, a 21-day streak and Weekly Community Picks. Real tasks, real 403s, real distribution — no token, no airdrop, no cash value.</div>
      <div class="row"><span class="chip">Questboard</span><span class="chip">Builder Ladder</span><span class="chip">21-Day Streak</span><span class="chip">Builder Path (KOC)</span></div>
    </div>
    <div class="terminal">
      <div class="tbar"><div class="dots"><i></i><i></i><i></i></div><div class="tname">builders-hub.log</div></div>
      <pre><span class="dim">$</span> open protocolbanks.com/builders

<span class="ok">quests</span>    real tasks · reputation only
<span class="ok">ladder</span>    builder → shipper → refuser → founding
<span class="ok">streak</span>    3 messages/day · 21 days/month
<span class="ok">koc</span>       weekly picks every Friday

<span class="err">no token</span>  <span class="err">no airdrop</span>  <span class="err">no farming</span></pre>
    </div>
  </div>
  <div class="foot">
    <div class="url">protocolbanks.com/builders</div>
    <div class="note">season 1 starts jan 2027<br>cards coming soon · escrow not live</div>
  </div>
</div>
</body></html>`

const browser = await chromium.launch({ args: ["--no-proxy-server"] })
const page = await browser.newPage({ viewport: { width: 1200, height: 675 }, deviceScaleFactor: 1 })
await page.setContent(html, { waitUntil: "load" })
await page.evaluate(() => document.fonts.ready)
await page.waitForTimeout(400)
await page.screenshot({ path: path.join(OUT, "builders-hub.png") })
await browser.close()
console.log("saved", path.join(OUT, "builders-hub.png"))
