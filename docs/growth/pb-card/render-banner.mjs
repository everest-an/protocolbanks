import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { chromium } from "playwright"

const DIR = path.dirname(fileURLToPath(import.meta.url))
const LOGO_MARK = `data:image/png;base64,${fs.readFileSync(path.resolve(DIR, "../../../public/logo.png")).toString("base64")}`
const LOGO_WORD = `data:image/png;base64,${fs.readFileSync(path.resolve(DIR, "../../../public/logo-text-black.png")).toString("base64")}`
const html = fs.readFileSync(path.join(DIR, "banner.html"), "utf8")
  .replaceAll("__LOGO_MARK__", LOGO_MARK)
  .replaceAll("__LOGO_WORD__", LOGO_WORD)
const tmp = path.join(DIR, "out", `_banner-${Date.now()}.html`)
fs.mkdirSync(path.dirname(tmp), { recursive: true })
fs.writeFileSync(tmp, html)
const out = path.join(DIR, "out", "x-banner-1500.png")

const browser = await chromium.launch({ args: ["--no-proxy-server"] })
try {
  const page = await browser.newPage({ viewport: { width: 1500, height: 500 }, deviceScaleFactor: 1 })
  await page.goto(`file://${tmp.replace(/\\/g, "/")}`, { waitUntil: "load" })
  await page.waitForTimeout(500)
  await page.screenshot({ path: out, clip: { x: 0, y: 0, width: 1500, height: 500 } })
  console.log(`wrote ${out}`)
} finally {
  await browser.close()
  fs.unlinkSync(tmp)
}
