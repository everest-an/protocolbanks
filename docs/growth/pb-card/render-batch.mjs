import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { chromium } from "playwright"

const DIR = path.dirname(fileURLToPath(import.meta.url))
const LOGO_MARK = `data:image/png;base64,${fs.readFileSync(path.resolve(DIR, "../../../public/logo.png")).toString("base64")}`
const LOGO_WORD = `data:image/png;base64,${fs.readFileSync(path.resolve(DIR, "../../../public/logo-text-black.png")).toString("base64")}`
const template = fs.readFileSync(path.join(DIR, "card.html"), "utf8")
  .replaceAll("__LOGO_MARK__", LOGO_MARK)
  .replaceAll("__LOGO_WORD__", LOGO_WORD)
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

const cards = [
  {
    out: "commerce.png",
    eyebrow: "COMMERCE",
    title: 'A payment is not<br>a <span class="red">commerce order</span>.',
    sub: "The order carries a termsHash. The payment carries the orderId.",
    code: `<span class="dim">quote</span>  →  accept
  →  deliver proof
  →  pay (orderId)
  →  complete

order.termsHash
payment.orderId`,
    foot: "quote · order · proof\npay · reputation",
  },
  {
    out: "trading-only.png",
    eyebrow: "TRADING GUARDRAILS",
    title: 'The agent can trade.<br>It cannot <span class="red">withdraw</span>.',
    sub: "Worst case is the budget you funded, not the account.",
    code: `<span class="dim">POST</span> /v1/agent/orders
{ "sizeUsd": 20 }
<span class="ok">200</span> fill · remaining $180.00

<span class="dim">POST</span> /v1/agent/withdraw
<span class="err">403</span> trading-only key`,
    foot: "per-order cap · daily cap\ncoin allowlist",
  },
  {
    out: "delivery-proof.png",
    eyebrow: "DELIVERY PROOF",
    title: '"The agent paid"<br>is not a <span class="red">receipt</span>.',
    sub: "Delivery proof is the difference between commerce and a tip.",
    code: `<span class="dim">order</span>    0x7f...c2
<span class="dim">seller</span>   0x4a...91
<span class="dim">amount</span>   $5.00 USDC
<span class="dim">proof</span>    sha256:9c...
<span class="dim">pay</span>      orderId=0x7f...c2

<span class="ok">delivered</span> · payment bound`,
    foot: "no escrow yet\ndirect, non-custodial",
  },
  {
    out: "audit.png",
    eyebrow: "AUDIT",
    title: 'Every call<br>has a <span class="red">receipt</span>.',
    sub: "Which key. Which cap. Which order. Which refusal.",
    code: `<span class="dim">GET</span> /v1/agent/state
{
  "key": "pb_...",
  "cap": "$100/call",
  "spent": "$20.00",
  "refused": 1
}

<span class="err">403</span> order ... cap $100`,
    foot: "per call · exportable\nhash-chained",
  },
]

const browser = await chromium.launch({ args: ["--no-proxy-server"] })
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 675 }, deviceScaleFactor: 2 })
  for (const card of cards) {
    const html = template
      .replace("__EYEBROW__", esc(card.eyebrow))
      .replace("__TITLE__", card.title)
      .replace("__SUB__", esc(card.sub))
      .replace("__CODE__", card.code)
      .replace("__FOOT__", esc(card.foot).replace(/\n/g, "<br>"))
    const tmp = path.join(DIR, "out", `_tmp-${card.out}.html`)
    fs.mkdirSync(path.dirname(tmp), { recursive: true })
    fs.writeFileSync(tmp, html)
    await page.goto(`file://${tmp.replace(/\\/g, "/")}`, { waitUntil: "load" })
    await page.waitForTimeout(350)
    const out = path.join(DIR, "out", card.out)
    await page.screenshot({ path: out, clip: { x: 0, y: 0, width: 1200, height: 675 } })
    fs.unlinkSync(tmp)
    console.log("wrote", out)
  }
} finally {
  await browser.close()
}
