-- 049_strategy_validation.sql
-- Freeze the meaning of a "screened" result: a single 90-day tournament is
-- provisional, not validated. v2 walk-forward results live in
-- validation_summary and are written by the validation runner.

ALTER TABLE "strategy_candidates"
  ADD COLUMN IF NOT EXISTS "validation_status" TEXT NOT NULL DEFAULT 'unvalidated';
ALTER TABLE "strategy_candidates"
  ADD COLUMN IF NOT EXISTS "validation_summary" JSONB;

-- The existing mean-reversion winner came from a single 90-day period and a
-- post-hoc gate change. Mark it provisional until the v2 walk-forward passes.
UPDATE "strategy_candidates"
SET "validation_status" = 'provisional'
WHERE "status" = 'screened' AND "validation_status" = 'unvalidated';
