-- 045_ai_usage.sql
-- Token-level AI spend for enterprise accounts. Stores counts and cost only;
-- never prompts, completions or provider credentials.

CREATE TABLE IF NOT EXISTS "ai_usage_records" (
  "id" TEXT NOT NULL,
  "owner_address" TEXT NOT NULL,
  "agent_id" TEXT,
  "customer" TEXT,
  "workflow" TEXT,
  "provider" TEXT NOT NULL,
  "model" TEXT NOT NULL,
  "input_tokens" INTEGER NOT NULL DEFAULT 0,
  "cached_input_tokens" INTEGER NOT NULL DEFAULT 0,
  "output_tokens" INTEGER NOT NULL DEFAULT 0,
  "cost_usd" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "occurred_at" TIMESTAMP(3) NOT NULL,
  "idempotency_key" TEXT,
  "metadata" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ai_usage_records_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ai_usage_records_owner_address_idempotency_key_key"
  ON "ai_usage_records"("owner_address", "idempotency_key");
CREATE INDEX IF NOT EXISTS "ai_usage_records_owner_address_occurred_at_idx"
  ON "ai_usage_records"("owner_address", "occurred_at");
CREATE INDEX IF NOT EXISTS "ai_usage_records_owner_address_agent_id_idx"
  ON "ai_usage_records"("owner_address", "agent_id");
CREATE INDEX IF NOT EXISTS "ai_usage_records_owner_address_customer_idx"
  ON "ai_usage_records"("owner_address", "customer");

ALTER TABLE "ai_usage_records" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ai_usage_records" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rls_ai_usage_records ON "ai_usage_records";
CREATE POLICY rls_ai_usage_records ON "ai_usage_records"
  FOR ALL
  USING (lower("owner_address") = lower(current_setting('app.wallet', true)))
  WITH CHECK (lower("owner_address") = lower(current_setting('app.wallet', true)));

-- The scoped application role normally has platform-wide DML grants. New
-- tables are explicit here so RLS_MODE=enforce works on every environment
-- where the role exists.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'prisma_application') THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON "ai_usage_records" TO prisma_application';
  END IF;
END
$$;
