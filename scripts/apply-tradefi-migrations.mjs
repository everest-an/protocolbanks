#!/usr/bin/env node
/**
 * Apply the TradeFi paper-stack SQL migrations in order using a direct
 * PostgreSQL URL (never a prisma+postgres Accelerate URL).
 *
 * Usage:
 *   TRADEFI_DATABASE_URL=postgres://... node scripts/apply-tradefi-migrations.mjs
 *   DIRECT_DATABASE_URL=postgres://... node scripts/apply-tradefi-migrations.mjs --check
 *
 * Each SQL file owns its transaction (BEGIN/COMMIT). The script stops on the
 * first failure and never claims success for a partially applied file.
 */
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import pg from "pg"

const ORDER = [
  "tradefi-b1.sql",
  "tradefi-budget.sql",
  "tradefi-bugA-release.sql",
  "tradefi-r2-channel.sql",
  "tradefi-follows.sql",
  "tradefi-signals.sql",
  "paper-ledger-b3.sql",
  "paper-fee-entry.sql",
  "paper-http-entry.sql",
  "paper-reconciliation.sql",
  "paper-sim-market.sql",
  "paper-journal-valuation.sql",
  "tradefi-chain-txs.sql",
  "tradefi-r4-reversals.sql",
  "tradefi-statement.sql",
  "tradefi-h1-feed-status.sql",
]

const raw =
  process.env.TRADEFI_DATABASE_URL ||
  process.env.DIRECT_DATABASE_URL ||
  process.env.DATABASE_URL ||
  ""
if (!/^postgres(ql)?:\/\//i.test(raw)) {
  console.error("A direct postgres:// URL is required (TRADEFI_DATABASE_URL or DIRECT_DATABASE_URL).")
  process.exit(2)
}
const checkOnly = process.argv.includes("--check")
const client = new pg.Client({ connectionString: raw, connectionTimeoutMillis: 15000 })
const started = Date.now()
try {
  await client.connect()
  const existing = await client.query(
    `SELECT schema_name FROM information_schema.schemata
     WHERE schema_name IN ('tradefi_budget','tradefi_statement','paper_ledger','paper_sim')
     ORDER BY 1`,
  )
  console.log("connected; existing schemas:", [...new Set(existing.rows.map((r) => r.schema_name))].join(",") || "(none)")
  if (checkOnly) {
    const tables = await client.query(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' AND (table_name LIKE 'tradefi%' OR table_name LIKE 'paper_%')
       ORDER BY 1`,
    )
    console.log("existing tradefi/paper tables:", tables.rows.length)
    for (const name of ORDER) {
      const file = resolve(process.cwd(), "scripts", name)
      readFileSync(file, "utf8")
    }
    console.log(`all ${ORDER.length} migration files found; no changes applied (--check)`)
  } else {
    for (const name of ORDER) {
      const file = resolve(process.cwd(), "scripts", name)
      const sql = readFileSync(file, "utf8")
      process.stdout.write(`applying ${name} ... `)
      await client.query(sql)
      console.log("ok")
    }
    console.log(`applied ${ORDER.length} migrations in ${Date.now() - started}ms`)
  }
} catch (error) {
  console.error("\nmigration failed:", error instanceof Error ? error.message : error)
  process.exitCode = 1
} finally {
  await client.end().catch(() => {})
}
