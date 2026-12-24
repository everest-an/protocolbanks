#!/usr/bin/env node
/**
 * Render a Protocol Bank social card (1200x675, 2x) from the local template.
 *
 * Usage:
 *   node render.mjs \
 *     --eyebrow "THE MANDATE LAYER" \
 *     --title 'The model asked for <span class="mark">$5,000</span>.<br>The server said <span class="red">no</span>.' \
 *     --sub "One key. Server-enforced caps. The money never moved." \
 *     --code '...' \
 *     --out out/403.png
 */
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const DIR = path.dirname(fileURLToPath(import.meta.url))
const LOGO_MARK = `data:image/png;base64,${fs.readFileSync(path.resolve(DIR, "../../../public/logo.png")).toString("base64")}`
const LOGO_WORD = `data:image/png;base64,${fs.readFileSync(path.resolve(DIR, "../../../public/logo-text-black.png")).toString("base64")}`
const args = process.argv.slice(2)
const arg = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}

const eyebrow = arg("eyebrow", "THE MANDATE LAYER")
const title = arg("title", 'The model asked for <span class="mark">$5,000</span>.<br>The server said <span class="red">no</span>.')
const sub = arg("sub", "One key. Server-enforced caps. The money never moved.")
const code = arg(
  "code",
  '<span class="dim">POST</span> /v1/agent/orders\n{ "sizeUsd": 5000 }\n\n<span class="err">403</span> order of $5000.00\n<span class="err">exceeds this key\'s</span>\n<span class="err">per-call cap of $100</span>'
)
const foot = arg("foot", "no wallet · real api\ncards coming soon")
const out = arg("out", "out/403.png")

const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")

const html = fs
  .readFileSync(path.join(DIR, "card.html"), "utf8")
  .replaceAll("__LOGO_MARK__", LOGO_MARK)
  .replaceAll("__LOGO_WORD__", LOGO_WORD)
  .replace("__EYEBROW__", esc(eyebrow))
  .replace("__TITLE__", title)
  .replace("__SUB__", esc(sub))
  .replace("__CODE__", code)
  .replace("__FOOT__", esc(foot).replace(/\n/g, "<br>"))

const outPath = path.resolve(DIR, out)
fs.mkdirSync(path.dirname(outPath), { recursive: true })
const tmp = path.join(DIR, "out", `_tmp-${Date.now()}.html`)
fs.mkdirSync(path.dirname(tmp), { recursive: true })
fs.writeFileSync(tmp, html)

let chromium
try {
  ;({ chromium } = await import("playwright"))
} catch {
  console.error("Playwright not installed. Run: npm install && npx playwright install chromium")
  process.exit(2)
}

const browser = await chromium.launch({ args: ["--no-proxy-server"] })
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 675 }, deviceScaleFactor: 2 })
  await page.goto(`file://${tmp.replace(/\\/g, "/")}`, { waitUntil: "load" })
  await page.waitForTimeout(600)
  await page.screenshot({ path: outPath, clip: { x: 0, y: 0, width: 1200, height: 675 } })
  console.log(`wrote ${outPath}`)
} finally {
  await browser.close()
  fs.unlinkSync(tmp)
}
