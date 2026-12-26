-- 056_strategy_trials.sql
-- Global trial registry for multiple-testing correction (DSR / adjusted p).
-- Append-only by fingerprint; no tenant data, no RLS.

CREATE TABLE IF NOT EXISTS "strategy_trials" (
  "id" TEXT NOT NULL,
  "fingerprint" TEXT NOT NULL,
  "protocol" TEXT NOT NULL,
  "family" TEXT NOT NULL,
  "variant_label" TEXT,
  "params" JSONB NOT NULL,
  "dataset" TEXT NOT NULL,
  "window_start" TIMESTAMP(3),
  "window_end" TIMESTAMP(3),
  "source" TEXT NOT NULL DEFAULT 'validation',
  "outcome" TEXT,
  "metrics" JSONB,
  "run_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "strategy_trials_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "strategy_trials_fingerprint_key"
  ON "strategy_trials"("fingerprint");
CREATE INDEX IF NOT EXISTS "strategy_trials_protocol_family_idx"
  ON "strategy_trials"("protocol", "family");
CREATE INDEX IF NOT EXISTS "strategy_trials_protocol_created_at_idx"
  ON "strategy_trials"("protocol", "created_at");
CREATE INDEX IF NOT EXISTS "strategy_trials_created_at_idx"
  ON "strategy_trials"("created_at");
