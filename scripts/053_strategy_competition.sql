-- 053_strategy_competition.sql
-- Paper-only model/agent competition seats. No tenant data; no RLS.

CREATE TABLE IF NOT EXISTS "strategy_competition_seats" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "model" TEXT NOT NULL,
  "family" TEXT NOT NULL,
  "params" JSONB NOT NULL,
  "rationale" TEXT,
  "wallet_address" TEXT NOT NULL,
  "candidate_id" TEXT NOT NULL,
  "deployment_id" TEXT NOT NULL,
  "budget_usd" DOUBLE PRECISION NOT NULL DEFAULT 500,
  "status" TEXT NOT NULL DEFAULT 'active',
  "promotion_status" TEXT NOT NULL DEFAULT 'none',
  "proposal_source" TEXT NOT NULL DEFAULT 'llm',
  "last_error" TEXT,
  "last_proposed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "strategy_competition_seats_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "strategy_competition_seats_name_key"
  ON "strategy_competition_seats"("name");
CREATE UNIQUE INDEX IF NOT EXISTS "strategy_competition_seats_wallet_address_key"
  ON "strategy_competition_seats"("wallet_address");
CREATE INDEX IF NOT EXISTS "strategy_competition_seats_status_created_at_idx"
  ON "strategy_competition_seats"("status", "created_at");
