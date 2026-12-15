-- 054_competition_per_wallet.sql
-- Scope competition seats by owner wallet. Existing rows become the platform demo.

ALTER TABLE "strategy_competition_seats"
  ADD COLUMN IF NOT EXISTS "owner_address" TEXT NOT NULL DEFAULT 'platform';

DROP INDEX IF EXISTS "strategy_competition_seats_name_key";

CREATE UNIQUE INDEX IF NOT EXISTS "strategy_competition_seats_owner_address_name_key"
  ON "strategy_competition_seats"("owner_address", "name");

CREATE INDEX IF NOT EXISTS "strategy_competition_seats_owner_address_status_idx"
  ON "strategy_competition_seats"("owner_address", "status");
