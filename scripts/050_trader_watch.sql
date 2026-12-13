-- 050_trader_watch.sql
-- Public Hyperliquid addresses and daily snapshots for Trader Watch. These are
-- platform-wide research rows, not tenant data; no RLS.

CREATE TABLE IF NOT EXISTS "tracked_traders" (
  "id" TEXT NOT NULL,
  "address" TEXT NOT NULL,
  "label" TEXT,
  "note" TEXT,
  "source" TEXT NOT NULL DEFAULT 'seed',
  "active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tracked_traders_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "tracked_traders_address_key"
  ON "tracked_traders"("address");
CREATE INDEX IF NOT EXISTS "tracked_traders_active_idx"
  ON "tracked_traders"("active");

CREATE TABLE IF NOT EXISTS "trader_snapshots" (
  "id" TEXT NOT NULL,
  "tracked_trader_id" TEXT NOT NULL,
  "address" TEXT NOT NULL,
  "captured_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "equity" DOUBLE PRECISION NOT NULL,
  "month_pnl" DOUBLE PRECISION,
  "month_volume" DOUBLE PRECISION,
  "positions" INTEGER NOT NULL DEFAULT 0,
  "fills_sampled" INTEGER NOT NULL DEFAULT 0,
  "sampled_days" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "fills_per_day" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "unique_coins" INTEGER NOT NULL DEFAULT 0,
  "open_longs" INTEGER NOT NULL DEFAULT 0,
  "open_shorts" INTEGER NOT NULL DEFAULT 0,
  "win_rate" DOUBLE PRECISION,
  "closed_pnl" DOUBLE PRECISION,
  "avg_fill_interval_minutes" DOUBLE PRECISION,
  "largest_position_usd" DOUBLE PRECISION,
  "style" TEXT NOT NULL,
  "confidence" TEXT NOT NULL,
  "metrics" JSONB,
  CONSTRAINT "trader_snapshots_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "trader_snapshots_tracked_trader_id_fkey"
    FOREIGN KEY ("tracked_trader_id") REFERENCES "tracked_traders"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "trader_snapshots_tracked_trader_id_captured_at_idx"
  ON "trader_snapshots"("tracked_trader_id", "captured_at");
CREATE INDEX IF NOT EXISTS "trader_snapshots_address_captured_at_idx"
  ON "trader_snapshots"("address", "captured_at");
