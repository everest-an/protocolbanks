-- 048_strategy_deployments.sql
-- Per-wallet paper/live strategy deployments and trade attribution.

CREATE TABLE IF NOT EXISTS "strategy_deployments" (
  "id" TEXT NOT NULL,
  "wallet_address" TEXT NOT NULL,
  "candidate_id" TEXT NOT NULL,
  "family" TEXT NOT NULL,
  "params" JSONB NOT NULL,
  "stage" TEXT NOT NULL DEFAULT 'paper',
  "status" TEXT NOT NULL DEFAULT 'active',
  "budget_usd" DOUBLE PRECISION NOT NULL DEFAULT 500,
  "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "ended_at" TIMESTAMP(3),
  "metrics" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "strategy_deployments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "strategy_deployments_candidate_id_fkey"
    FOREIGN KEY ("candidate_id") REFERENCES "strategy_candidates"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "strategy_deployments_wallet_address_status_stage_idx"
  ON "strategy_deployments"("wallet_address", "status", "stage");
CREATE INDEX IF NOT EXISTS "strategy_deployments_candidate_id_idx"
  ON "strategy_deployments"("candidate_id");

ALTER TABLE "strategy_deployments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "strategy_deployments" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_strategy_deployments ON "strategy_deployments";
CREATE POLICY rls_strategy_deployments ON "strategy_deployments"
  FOR ALL
  USING (lower("wallet_address") = lower(current_setting('app.wallet', true)))
  WITH CHECK (lower("wallet_address") = lower(current_setting('app.wallet', true)));

ALTER TABLE "trade_records"
  ADD COLUMN IF NOT EXISTS "strategy_deployment_id" TEXT;
CREATE INDEX IF NOT EXISTS "trade_records_strategy_deployment_id_idx"
  ON "trade_records"("strategy_deployment_id");
