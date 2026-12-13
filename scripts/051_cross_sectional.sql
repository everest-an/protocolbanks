-- 051_cross_sectional.sql
-- Cross-sectional strategies can be validated before the single-asset runtime
-- supports them. Mark such candidates as validation-only so paper deployment
-- cannot silently fall back to the default strategy.

ALTER TABLE "strategy_candidates"
  ADD COLUMN IF NOT EXISTS "runtime_supported" BOOLEAN NOT NULL DEFAULT true;
