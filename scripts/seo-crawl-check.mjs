#!/usr/bin/env node
/**
 * SEO crawl check for the public sitemap.
 *
 * Usage:
 *   node scripts/seo-crawl-check.mjs [baseUrl]
 *   node scripts/seo-crawl-check.mjs https://www.protocolbanks.com
 *
 * For every <loc> in <baseUrl>/sitemap.xml this asserts:
 *   - HTTP 200
 *   - exactly one non-empty <title>
 *   - one <meta name="description"> with content
 *   - one <link rel="canonical"> equal to the sitemap URL
 *   - og:title, og:description, og:image and twitter:card
 *   - no robots noindex (a noindex page must not be in the sitemap)
 *   - every application/ld+json block parses as JSON
 *
 * Exits 1 if any URL fails; prints a per-URL line and a summary.
 */

const base = (process.argv[2] || "https://www.protocolbanks.com").replace(/\/+$/, "")
const CONCURRENCY = 6

function decodeEntities(value) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
}

function extractAttributes(html, tagName) {
  const tags = []
  const regex = new RegExp(`<${tagName}\\b[^>]*>`, "gi")
  let match
  while ((match = regex.exec(html)) !== null) {
    const tag = match[0]
    const attrs = {}
    const attrRegex = /([a-zA-Z0-9:-]+)\s*=\s*"([^"]*)"/g
    let attr
    while ((attr = attrRegex.exec(tag)) !== null) {
      attrs[attr[1].toLowerCase()] = decodeEntities(attr[2])
    }
    tags.push(attrs)
  }
  return tags
}

function checkHtml(url, status, html) {
  const errors = []
  if (status !== 200) errors.push(`HTTP ${status}`)

  const titles = [...html.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title>/gi)].map((m) => m[1].trim())
  if (titles.length !== 1) errors.push(`expected 1 <title>, found ${titles.length}`)
  else if (!titles[0]) errors.push("empty <title>")

  const metas = extractAttributes(html, "meta")
  const links = extractAttributes(html, "link")

  const description = metas.find((m) => (m.name || "").toLowerCase() === "description")
  if (!description || !description.content) errors.push("missing meta description")

  const robots = metas.find((m) => (m.name || "").toLowerCase() === "robots")
  if (robots && /noindex/i.test(robots.content || "")) errors.push("noindex page listed in sitemap")

  const canonical = links.find((l) => (l.rel || "").toLowerCase() === "canonical")
  if (!canonical || !canonical.href) errors.push("missing canonical")
  else if (canonical.href.replace(/\/+$/, "") !== url.replace(/\/+$/, "")) {
    errors.push(`canonical mismatch: ${canonical.href}`)
  }

  for (const property of ["og:title", "og:description", "og:image"]) {
    const tag = metas.find((m) => (m.property || "").toLowerCase() === property)
    if (!tag || !tag.content) errors.push(`missing ${property}`)
  }
  const twitterCard = metas.find((m) => (m.name || "").toLowerCase() === "twitter:card")
  if (!twitterCard || !twitterCard.content) errors.push("missing twitter:card")

  const jsonLdBlocks = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)]
  if (jsonLdBlocks.length === 0) errors.push("no JSON-LD block")
  for (const block of jsonLdBlocks) {
    try {
      JSON.parse(block[1].trim())
    } catch (error) {
      errors.push(`invalid JSON-LD: ${error.message}`)
    }
  }
  return errors
}

async function fetchText(url) {
  const response = await fetch(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(30_000),
    headers: { "user-agent": "protocolbanks-seo-crawl-check" },
  })
  return { status: response.status, text: await response.text() }
}

async function main() {
  const sitemapUrl = `${base}/sitemap.xml`
  const { status: sitemapStatus, text: sitemapXml } = await fetchText(sitemapUrl)
  if (sitemapStatus !== 200) {
    console.error(`sitemap ${sitemapUrl} -> HTTP ${sitemapStatus}`)
    process.exit(1)
  }
  const urls = [...sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim())
  if (urls.length === 0) {
    console.error("sitemap contains no <loc> entries")
    process.exit(1)
  }
  console.log(`Checking ${urls.length} URLs from ${sitemapUrl}\n`)

  const results = new Array(urls.length)
  let next = 0
  async function worker() {
    while (next < urls.length) {
      const index = next
      next += 1
      const url = urls[index]
      try {
        const { status, text } = await fetchText(url)
        results[index] = { url, errors: checkHtml(url, status, text) }
      } catch (error) {
        results[index] = { url, errors: [`fetch failed: ${error.message}`] }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, urls.length) }, () => worker()))

  let failed = 0
  for (const result of results) {
    if (result.errors.length === 0) {
      console.log(`PASS ${result.url}`)
    } else {
      failed += 1
      console.log(`FAIL ${result.url}`)
      for (const error of result.errors) console.log(`     - ${error}`)
    }
  }
  console.log(`\n${results.length - failed}/${results.length} passed, ${failed} failed`)
  process.exit(failed === 0 ? 0 : 1)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
