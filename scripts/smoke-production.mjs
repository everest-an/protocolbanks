#!/usr/bin/env node
/**
 * Production smoke check.
 *
 * Usage: node scripts/smoke-production.mjs [baseUrl]
 * Exits 1 if any public page, key API, or the hosted MCP handshake fails.
 */
const base = (process.argv[2] || "https://www.protocolbanks.com").replace(/\/+$/, "")

const PAGES = [
  "/",
  "/builders",
  "/sandbox",
  "/guides",
  "/leaderboard",
  "/strategy",
  "/strategy/daily",
  "/agent-api",
  "/agent-commerce",
  "/mcp",
  "/pricing",
  "/docs",
]
const APIS = [
  "/api/health",
  "/api/prices",
  "/api/billing/plans",
  "/api/strategies/leaderboard",
  "/api/strategies/public",
  "/api/strategies/insights/daily",
  "/api/v1/agent/commerce/directory",
  "/api/v1/agent/commerce/reputation?address=0x0000000000000000000000000000000000000001",
  "/api/status",
]
const AUTH_ENDPOINTS = ["/api/admin/analytics", "/api/strategies/live-pilot"]

async function statusOf(path, init) {
  const res = await fetch(`${base}${path}`, { redirect: "manual", ...init })
  return res
}

async function main() {
  const failures = []
  let checks = 0

  for (const path of PAGES) {
    checks++
    try {
      const res = await statusOf(path)
      if (res.status !== 200) failures.push(`${path}: HTTP ${res.status}`)
    } catch (e) {
      failures.push(`${path}: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  for (const path of APIS) {
    checks++
    try {
      const res = await statusOf(path)
      if (res.status !== 200) failures.push(`${path}: HTTP ${res.status}`)
      if (path === "/api/status") {
        const body = await res.json().catch(() => null)
        const unknown = (body?.components || []).filter((c) => c.status === "unknown")
        if (unknown.length) failures.push(`/api/status exposes unknown components: ${unknown.map((c) => c.name).join(", ")}`)
      }
    } catch (e) {
      failures.push(`${path}: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  for (const path of AUTH_ENDPOINTS) {
    checks++
    try {
      const res = await statusOf(path)
      if (res.status !== 401) failures.push(`${path}: expected 401 without auth, got ${res.status}`)
    } catch (e) {
      failures.push(`${path}: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  checks++
  try {
    const init = await fetch(`${base}/api/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "smoke", version: "1" } },
      }),
    })
    const body = await init.json().catch(() => null)
    if (init.status !== 200 || !body?.result?.serverInfo?.name) {
      failures.push(`/api/mcp initialize: HTTP ${init.status}`)
    }
    const list = await fetch(`${base}/api/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }),
    })
    const listBody = await list.json().catch(() => null)
    const count = listBody?.result?.tools?.length || 0
    if (list.status !== 200 || count < 20) failures.push(`/api/mcp tools/list: ${count} tools, HTTP ${list.status}`)
  } catch (e) {
    failures.push(`/api/mcp: ${e instanceof Error ? e.message : String(e)}`)
  }

  console.log(`smoke ${base}: ${checks} checks, ${failures.length} failed`)
  for (const failure of failures) console.error(`  FAIL ${failure}`)
  if (failures.length) process.exit(1)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
