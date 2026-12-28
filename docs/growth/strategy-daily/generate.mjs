#!/usr/bin/env node
/**
 * Strategy Lab Daily generator.
 *
 * Fetches the public daily brief from the deployed API (or reads --from-file),
 * writes out/daily-<date>.json, then renders two branded 1200x675 @2x PNGs:
 *   out/whale-board-<date>.png
 *   out/strategy-board-<date>.png
 *
 * Usage:
 *   node docs/growth/strategy-daily/generate.mjs
 *   node docs/growth/strategy-daily/generate.mjs --window 30d --api https://www.protocolbanks.com/api/strategies/insights/daily
 *   node docs/growth/strategy-daily/generate.mjs --from-file out/daily-2026-12-28.json --no-render
 */
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { whaleBoardHtml, strategyBoardHtml } from "./charts.mjs"

const DIR = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(DIR, "../../..")
const OUT_DIR = path.join(DIR, "out")
const TMP_DIR = path.join(ROOT, ".private", "tmp", "strategy-daily")
fs.mkdirSync(OUT_DIR, { recursive: true })
fs.mkdirSync(TMP_DIR, { recursive: true })
// Keep Chrome/Playwright temp files off a potentially full C: drive.
process.env.TEMP = TMP_DIR
process.env.TMP = TMP_DIR

const args = process.argv.slice(2)
const arg = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}
const has = (name) => args.includes(`--${name}`)

const WINDOW = arg("window", "30d")
const API = arg("api", "https://www.protocolbanks.com/api/strategies/insights/daily")
const FROM_FILE = arg("from-file", null)
const SHOULD_RENDER = !has("no-render")

async function loadBrief() {
  if (FROM_FILE) {
    return JSON.parse(fs.readFileSync(path.resolve(ROOT, FROM_FILE), "utf8"))
  }
  const url = `${API}${API.includes("?") ? "&" : "?"}window=${encodeURIComponent(WINDOW)}`
  let lastError = null
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(url, { headers: { accept: "application/json" } })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return await response.json()
    } catch (error) {
      lastError = error
      await new Promise((resolve) => setTimeout(resolve, 1500))
    }
  }
  throw new Error(`Could not load daily brief from ${url}: ${lastError?.message || lastError}`)
}

const brief = await loadBrief()
if (!brief || !brief.whales || !brief.strategy || !brief.social) {
  throw new Error("Unexpected daily brief shape")
}
const date = brief.date
const jsonPath = path.join(OUT_DIR, `daily-${date}.json`)
fs.writeFileSync(jsonPath, JSON.stringify(brief, null, 2))
console.log(`wrote ${jsonPath}`)

const assets = {
  logoMark: `data:image/png;base64,${fs.readFileSync(path.join(ROOT, "public/logo.png")).toString("base64")}`,
  logoWord: `data:image/png;base64,${fs.readFileSync(path.join(ROOT, "public/logo-text-black.png")).toString("base64")}`,
}

const imagePaths = []
if (SHOULD_RENDER) {
  let chromium
  try {
    ;({ chromium } = await import("playwright"))
  } catch {
    console.error("Playwright not installed (expected in repo root node_modules)")
    process.exit(2)
  }
  let browser
  try {
    browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--no-proxy-server"] })
  } catch {
    browser = await chromium.launch({ headless: true, args: ["--no-proxy-server"] })
  }
  try {
    const cards = [
      ["whale-board", whaleBoardHtml(brief, assets)],
      ["strategy-board", strategyBoardHtml(brief, assets)],
    ]
    for (const [name, html] of cards) {
      const page = await browser.newPage({ viewport: { width: 1200, height: 675 }, deviceScaleFactor: 2 })
      await page.setContent(html, { waitUntil: "load" })
      await page.waitForTimeout(250)
      const outPath = path.join(OUT_DIR, `${name}-${date}.png`)
      await page.screenshot({ path: outPath, clip: { x: 0, y: 0, width: 1200, height: 675 } })
      await page.close()
      imagePaths.push(outPath)
      console.log(`wrote ${outPath}`)
    }
  } finally {
    await browser.close()
  }
}

console.log("\n--- POST TEXT (<=280, no link) ---")
console.log(brief.social.postText)
console.log(`chars=${brief.social.postText.length}`)
console.log("\n--- SELF REPLY ---")
console.log(brief.social.replyText)
if (imagePaths.length) console.log("\n--- IMAGES ---\n" + imagePaths.join("\n"))
