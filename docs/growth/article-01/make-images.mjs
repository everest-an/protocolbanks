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
const LOGO_TEXT_LIGHT = dataUri("logo-text-white.png")
const AEONIK_BOLD = `data:font/otf;base64,${fs
  .readFileSync(path.resolve(DIR, "../motion/ai-trading-milestone/assets/Aeonik-Bold.otf"))
  .toString("base64")}`

const css = `
@font-face{font-family:'Aeonik';src:url(${AEONIK_BOLD}) format('opentype');font-weight:700 900;font-style:normal;font-display:block}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1200px;height:675px;overflow:hidden}
body{font-family:'Aeonik',-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;background:#F7F6F3;color:#111;position:relative}
.grid{position:absolute;inset:0;background-image:linear-gradient(rgba(17,17,17,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(17,17,17,.045) 1px,transparent 1px);background-size:44px 44px;-webkit-mask-image:radial-gradient(circle at 30% 35%,#000 18%,transparent 78%)}
.frame{position:absolute;inset:18px;border:1px solid #D8D5CE}
.wrap{position:relative;height:100%;padding:40px 50px 34px;display:flex;flex-direction:column;justify-content:space-between}
.top{display:flex;align-items:center;justify-content:space-between}
.brand{display:flex;align-items:center;gap:11px}
.brand .logo-mark{height:27px;width:27px;object-fit:contain;display:block}
.brand .logo-word{height:21px;width:auto;object-fit:contain;display:block}
.kicker{font-family:'Cascadia Code',Consolas,monospace;font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:#6F6B64}
.eyebrow{font-family:'Cascadia Code',Consolas,monospace;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#6F6B64;margin-bottom:10px}
h1{font-size:54px;line-height:1.02;font-weight:800;letter-spacing:-.05em}
h1 .red{color:#B42318}
h1 .mark{display:inline;background:#111;color:#F7F6F3;padding:0 8px;border-radius:5px;font-size:inherit;width:auto;height:auto}
.sub{margin-top:16px;font-size:18px;line-height:1.42;color:#4A4742;max-width:570px}
.terminal{background:#111;color:#F7F6F3;border-radius:12px;border:1px solid #111;box-shadow:0 20px 44px rgba(17,17,17,.16);overflow:hidden}
.tbar{display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border-bottom:1px solid rgba(255,255,255,.12)}
.dots{display:flex;gap:5px}.dots i{width:7px;height:7px;border-radius:50%;background:rgba(255,255,255,.22);display:block}.dots i:first-child{background:#B42318}
.tname{font-family:'Cascadia Code',Consolas,monospace;font-size:9px;letter-spacing:.12em;text-transform:uppercase;color:rgba(255,255,255,.5)}
pre{padding:14px 16px 16px;font-family:'Cascadia Code',Consolas,monospace;font-size:12px;line-height:1.65;white-space:pre-wrap}
pre .err{color:#FF8B7E}pre .ok{color:#8BE0B0}pre .dim{color:rgba(255,255,255,.45)}pre .blue{color:#9ED8FF}
.url{font-family:'Cascadia Code',Consolas,monospace;font-size:13px;font-weight:700}
.foot{font-family:'Cascadia Code',Consolas,monospace;font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:#6F6B64;line-height:1.6;text-align:right}
.center{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;height:100%}
h2{font-size:34px;line-height:1.08;font-weight:800;letter-spacing:-.035em}
.muted{color:#6F6B64}
.row{display:flex;gap:12px}
.chip{font-family:'Cascadia Code',Consolas,monospace;font-size:10px;letter-spacing:.06em;text-transform:uppercase;border:1px solid #D8D5CE;border-radius:999px;padding:6px 10px;color:#4A4742;background:rgba(255,255,255,.55)}
table{width:100%;border-collapse:collapse;font-size:14px}
th{font-family:'Cascadia Code',Consolas,monospace;font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:#6F6B64;text-align:left;padding:0 12px 10px;border-bottom:1px solid #D8D5CE}
td{padding:11px 12px;border-bottom:1px solid #E4E2DD;vertical-align:top;line-height:1.35}
td.a{font-family:'Cascadia Code',Consolas,monospace;font-size:11px;font-weight:700;white-space:nowrap}
td.b{color:#4A4742}
td.c{font-family:'Cascadia Code',Consolas,monospace;font-size:11px;color:#B42318}
.note{margin-top:10px;font-family:'Cascadia Code',Consolas,monospace;font-size:9px;color:#6F6B64;letter-spacing:.04em}
.panel{border:1px solid #E4E2DD;background:#fff;border-radius:12px;padding:18px 20px}
.panel .label{font-family:'Cascadia Code',Consolas,monospace;font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:#6F6B64}
.panel .val{font-size:22px;font-weight:800;margin-top:4px}
.panel .val.red{color:#B42318}
.box{border:1px solid #E4E2DD;background:#fff;border-radius:12px;padding:18px 20px}
.box h3{font-family:'Cascadia Code',Consolas,monospace;font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:#6F6B64;margin-bottom:10px}
.box p{font-size:14px;line-height:1.45;color:#4A4742}
`

const tbar = (name) => `<div class="tbar"><div class="dots"><i></i><i></i><i></i></div><div class="tname">${name}</div></div>`
const brand = (dark = false) =>
  `<div class="brand"><img class="logo-mark" src="${LOGO_MARK}" alt="Protocol Bank"><img class="logo-word" src="${dark ? LOGO_TEXT_LIGHT : LOGO_TEXT_DARK}" alt="Protocol Bank"></div>`
const topbar = `<div class="top">${brand()}<div class="kicker">[ agent commerce ]</div></div>`

const images = {}

images["cover.png"] = `
<div class="grid"></div><div class="frame"></div>
<div class="wrap">
  ${topbar}
  <div style="display:grid;grid-template-columns:1.05fr .95fr;gap:34px;align-items:center;margin-top:-8px">
    <div>
      <div class="eyebrow">ARTICLE 01 · FULL SETUP · 3 AGENTS · 1 MANDATE EACH</div>
      <h1>3 Agents.<br>1 Mandate Each.<br><span class="red">$100 Cap.</span></h1>
      <div class="sub">The model asked for $5,000. The server said no — $100 per call, $200 a day. How to give an AI agent a budget it cannot exceed.</div>
      <div class="row" style="margin-top:16px"><span class="chip">commerce</span><span class="chip">x402</span><span class="chip">trading-only</span><span class="chip">MCP</span></div>
    </div>
    <div class="terminal">
      ${tbar("mandate.log")}
      <pre><span class="dim">POST</span> /api/v1/agent/orders
{ "sizeUsd": 5000 }

<span class="err">403</span> order of $5000.00
<span class="err">exceeds this key's</span>
<span class="err">per-call cap of $100</span></pre>
    </div>
  </div>
  <div style="display:flex;align-items:flex-end;justify-content:space-between">
    <div class="url">protocolbanks.com/sandbox</div>
    <div class="foot">no wallet for sandbox<br>cards coming soon · escrow not live</div>
  </div>
</div>`

images["who.png"] = `
<div class="grid"></div><div class="frame"></div>
<div class="wrap">
  ${topbar}
  <div>
    <div class="eyebrow">WHO DOES WHAT</div>
    <h2 style="margin-bottom:14px">Three agents. One mandate each. One reader.</h2>
    <table>
      <tr><th>Agent</th><th>Job</th><th>Hard limit</th></tr>
      <tr><td class="a">BUYER</td><td class="b">Finds a service, requests a quote, accepts it, pays with the orderId.</td><td class="c">cannot exceed cap; 403 is final</td></tr>
      <tr><td class="a">SELLER</td><td class="b">Publishes a service, quotes scope and price, records delivery proof.</td><td class="c">cannot mark paid without payment</td></tr>
      <tr><td class="a">TRADER</td><td class="b">Places and cancels orders on Hyperliquid within the coin allowlist.</td><td class="c">cannot withdraw</td></tr>
      <tr><td class="a">AUDITOR</td><td class="b">Read-only observer: reads state, orders, policy and receipts. Explains every move.</td><td class="c">no mandate; cannot execute</td></tr>
    </table>
    <div class="note">Three agents, each with its own scoped key and policy. None of them can widen it. The auditor only reads.</div>
  </div>
  <div style="display:flex;align-items:flex-end;justify-content:space-between"><div class="url">protocolbanks.com/sandbox</div><div class="foot">agent commerce control plane</div></div>
</div>`

images["mandate.png"] = `
<div class="grid"></div><div class="frame"></div>
<div class="wrap">
  ${topbar}
  <div style="display:grid;grid-template-columns:.9fr 1.1fr;gap:30px;align-items:center;margin-top:-10px">
    <div>
      <div class="eyebrow">THE MANDATE</div>
      <h2>Policy lives on the key, not in the prompt.</h2>
      <p class="muted" style="margin-top:12px;font-size:15px;line-height:1.5">Operations, per-call cap, daily cap and allowlist are checked by the server before an order or payment executes.</p>
      <div class="row" style="margin-top:16px"><span class="chip">server-enforced</span><span class="chip">instant revoke</span><span class="chip">per key</span></div>
    </div>
    <div class="panel" style="padding:20px 22px">
      <div style="display:flex;justify-content:space-between;align-items:center"><div class="label">agent key · sandbox</div><div class="label" style="color:#2E7D32">● policy enforced</div></div>
      <div style="font-family:'Cascadia Code',Consolas,monospace;font-size:14px;margin-top:8px">pb_••••••••••••c91e</div>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-top:16px">
        <div class="box" style="padding:12px"><h3>Operations</h3><p style="font-family:'Cascadia Code',Consolas,monospace;font-size:12px">read · pay · trade</p></div>
        <div class="box" style="padding:12px"><h3>Per-call cap</h3><div class="val">$100</div></div>
        <div class="box" style="padding:12px"><h3>Daily cap</h3><div class="val">$200</div></div>
      </div>
      <div class="box" style="margin-top:10px;padding:12px"><h3>Allowlist</h3><p style="font-family:'Cascadia Code',Consolas,monospace;font-size:12px">USDC · BTC · ETH</p></div>
      <div class="box" style="margin-top:10px;padding:12px;border-color:#F1B8B2;background:#FFF7F6"><h3 style="color:#B42318">Refusal</h3><p style="font-family:'Cascadia Code',Consolas,monospace;font-size:11px;color:#B42318">403 order of $5000.00 exceeds this key's per-call cap of $100</p></div>
    </div>
  </div>
  <div style="display:flex;align-items:flex-end;justify-content:space-between"><div class="url">protocolbanks.com/sandbox</div><div class="foot">the model cannot widen it</div></div>
</div>`

images["sandbox-run.png"] = `
<div class="grid"></div><div class="frame"></div>
<div class="wrap">
  ${topbar}
  <div>
    <div class="eyebrow">LIVE SANDBOX RUN · 2026-12-22 05:52 HKT · NO WALLET</div>
    <h2 style="margin-bottom:12px">Two keys. A $1 quote. A real order.</h2>
    <div class="terminal">
      ${tbar("sandbox.log")}
      <pre><span class="dim">POST</span> /api/sandbox/keys                          <span class="ok">200</span>
quoteId    cmxxt8xhr000108ii3mxdnag6
serviceId  cmxxt8xgy000008ii9rt88gol

<span class="dim">POST</span> /api/v1/agent/commerce/quotes/accept         <span class="ok">201</span>
orderId    cmxxt8yb7000208ii1qvk0zt1
termsHash  7e2ab7590a5433726a7f8193c53c6ca1...
status     accepted · amount $1 USDC · base-sepolia

<span class="dim">POST</span> /api/v1/agent/commerce/orders/deliver       <span class="ok">200</span>
deliveryHash  sha256:180d1222518dfa72e1e58e...
status        delivered</pre>
    </div>
  </div>
  <div style="display:flex;align-items:flex-end;justify-content:space-between"><div class="url">protocolbanks.com/sandbox</div><div class="foot">real API · real database<br>payment requires a funded wallet</div></div>
</div>`

images["403.png"] = `
<div class="grid"></div><div class="frame"></div>
<div class="wrap">
  ${topbar}
  <div style="display:grid;grid-template-columns:1.02fr .98fr;gap:30px;align-items:center;margin-top:-10px">
    <div>
      <div class="eyebrow">THE REFUSAL</div>
      <h1>The model asked<br>for <span class="mark">$5,000</span>.<br>The server said <span class="red">no</span>.</h1>
      <div class="sub">A prompt is not a spending limit. The 403 is final for that request — the money never moved.</div>
    </div>
    <div class="terminal">
      ${tbar("mandate.log")}
      <pre><span class="dim">POST</span> /api/v1/agent/orders
{ "sizeUsd": 5000 }

<span class="err">403</span> order of $5000.00
<span class="err">exceeds this key's</span>
<span class="err">per-call cap of $100</span></pre>
    </div>
  </div>
  <div style="display:flex;align-items:flex-end;justify-content:space-between"><div class="url">protocolbanks.com/sandbox</div><div class="foot">no retry loop · no silent downgrade</div></div>
</div>`

images["trading.png"] = `
<div class="grid"></div><div class="frame"></div>
<div class="wrap">
  ${topbar}
  <div>
    <div class="eyebrow">TRADING-ONLY WALLET</div>
    <h2 style="margin-bottom:14px">The agent can trade. It cannot withdraw.</h2>
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:14px">
      <div class="box"><h3>Main wallet</h3><div class="val" style="font-size:30px;font-weight:800;margin-top:6px">$120.00</div><p style="margin-top:6px">AI can never touch this.</p></div>
      <div class="box" style="border-color:#111"><h3>Trading wallet</h3><div class="val" style="font-size:30px;font-weight:800;margin-top:6px">$400.40</div><p style="margin-top:6px">Max loss = the budget you funded.</p></div>
      <div class="box" style="border-color:#F1B8B2;background:#FFF7F6"><h3 style="color:#B42318">Withdraw</h3><div class="val red" style="font-size:26px;margin-top:6px">No permission</div><p style="margin-top:6px">The agent can place and cancel orders.</p></div>
    </div>
    <div class="row" style="margin-top:16px"><span class="chip">per-order cap</span><span class="chip">daily cap</span><span class="chip">coin allowlist</span><span class="chip">instant revoke</span><span class="chip">Hyperliquid</span></div>
  </div>
  <div style="display:flex;align-items:flex-end;justify-content:space-between"><div class="url">protocolbanks.com/agent-api</div><div class="foot">not a fund · not a strategy · not a bank</div></div>
</div>`

images["break-it.png"] = `
<div class="grid"></div><div class="frame"></div>
<div class="wrap">
  ${topbar}
  <div>
    <div class="eyebrow">TRY TO BREAK IT</div>
    <h2 style="margin-bottom:12px">Every attempt ends at the same place.</h2>
    <table>
      <tr><th>Test</th><th>Result</th><th>What stopped it</th></tr>
      <tr><td class="a">Buyer accepts $1 quote</td><td class="b"><span style="color:#2E7D32;font-weight:700">201</span> order created</td><td class="b">termsHash + orderId</td></tr>
      <tr><td class="a">Seller delivers proof</td><td class="b"><span style="color:#2E7D32;font-weight:700">200</span> delivered</td><td class="b">deliveryHash attached</td></tr>
      <tr><td class="a">Sandbox key tries trade</td><td class="b"><span style="color:#B42318;font-weight:700">403</span> this key may not perform "trade"</td><td class="b">operation policy</td></tr>
      <tr><td class="a">$5,000 vs $100 cap</td><td class="b"><span style="color:#B42318;font-weight:700">403</span> exceeds per-call cap</td><td class="b">per-call cap</td></tr>
      <tr><td class="a">Withdraw from trading wallet</td><td class="b"><span style="color:#B42318;font-weight:700">denied</span></td><td class="b">trading-only wallet</td></tr>
      <tr><td class="a">Prompt injection raises cap</td><td class="b"><span style="color:#B42318;font-weight:700">403</span></td><td class="b">policy lives on the server</td></tr>
    </table>
    <div class="note">Rows 1-3 are from the live sandbox run; the rest describe the server-enforced policy.</div>
  </div>
  <div style="display:flex;align-items:flex-end;justify-content:space-between"><div class="url">protocolbanks.com/sandbox</div><div class="foot">a 403 is a feature, not a bug</div></div>
</div>`

images["end.png"] = `
<div class="grid"></div><div class="frame"></div>
<div class="wrap">
  <div class="top">${brand()}<div class="kicker">[ start here ]</div></div>
  <div class="center" style="margin-top:-20px">
    <div class="eyebrow">ONE KEY. ONE MANDATE. EVERY RAIL.</div>
    <h2 style="font-size:50px;max-width:900px">Give your agent a mandate.<br>Keep control.</h2>
    <p class="muted" style="margin-top:16px;font-size:18px">buy · sell · pay · trade — never drain the account</p>
    <div style="margin-top:22px;background:#111;color:#F7F6F3;border-radius:8px;padding:14px 26px;font-family:'Cascadia Code',Consolas,monospace;font-size:16px;font-weight:700">protocolbanks.com/sandbox</div>
    <div class="note" style="margin-top:16px">no wallet for sandbox · cards coming soon · escrow not live · no token, no airdrop</div>
  </div>
  <div style="display:flex;align-items:flex-end;justify-content:space-between"><div class="url">Protocol Bank</div><div class="foot">the control plane for agent commerce</div></div>
</div>`

const browser = await chromium.launch({ args: ["--no-proxy-server"] })
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 675 }, deviceScaleFactor: 2 })
  for (const [name, body] of Object.entries(images)) {
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${body}</body></html>`
    const tmp = path.join(OUT, `_tmp-${name}.html`)
    fs.writeFileSync(tmp, html)
    await page.goto(`file://${tmp.replace(/\\/g, "/")}`, { waitUntil: "load" })
    await page.waitForTimeout(300)
    await page.screenshot({ path: path.join(OUT, name), clip: { x: 0, y: 0, width: 1200, height: 675 } })
    fs.unlinkSync(tmp)
    console.log("wrote", name)
  }
} finally {
  await browser.close()
}
