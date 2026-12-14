-- 052_regime_validation.sql
-- Manual regime thresholds for the conditional performance matrix. Global
-- research config, not tenant data; no RLS.

CREATE TABLE IF NOT EXISTS "strategy_regime_config" (
  "id" TEXT NOT NULL DEFAULT 'global',
  "trend_threshold_pct" DOUBLE PRECISION NOT NULL DEFAULT 5,
  "vol_threshold_pct" DOUBLE PRECISION NOT NULL DEFAULT 45,
  "dispersion_threshold_pct" DOUBLE PRECISION NOT NULL DEFAULT 5,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "strategy_regime_config_pkey" PRIMARY KEY ("id")
);
