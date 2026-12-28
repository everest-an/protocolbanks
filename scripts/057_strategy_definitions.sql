-- 057_strategy_definitions.sql
-- First-class strategy definitions: identity, visibility and fork graph.
-- Additive only: no changes to trade_records, strategy_deployments or execution.
-- Backfills one definition per existing competition seat so every public
-- leaderboard row has a profile page (platform seats become public; other
-- owners stay private with an opaque slug so no wallet data leaks into URLs).

CREATE TABLE IF NOT EXISTS "strategy_definitions" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "owner_address" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "summary" TEXT,
  "thesis" TEXT,
  "family" TEXT NOT NULL,
  "params" JSONB NOT NULL,
  "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "source" TEXT NOT NULL DEFAULT 'manual',
  "visibility" TEXT NOT NULL DEFAULT 'private',
  "status" TEXT NOT NULL DEFAULT 'active',
  "version" INTEGER NOT NULL DEFAULT 1,
  "forked_from_id" TEXT,
  "competition_seat_id" TEXT,
  "published_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "strategy_definitions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "strategy_definitions_slug_key"
  ON "strategy_definitions"("slug");
CREATE UNIQUE INDEX IF NOT EXISTS "strategy_definitions_competition_seat_id_key"
  ON "strategy_definitions"("competition_seat_id");
CREATE INDEX IF NOT EXISTS "strategy_definitions_owner_address_status_idx"
  ON "strategy_definitions"("owner_address", "status");
CREATE INDEX IF NOT EXISTS "strategy_definitions_visibility_status_idx"
  ON "strategy_definitions"("visibility", "status");
CREATE INDEX IF NOT EXISTS "strategy_definitions_family_idx"
  ON "strategy_definitions"("family");
CREATE INDEX IF NOT EXISTS "strategy_definitions_forked_from_id_idx"
  ON "strategy_definitions"("forked_from_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'strategy_definitions_forked_from_id_fkey'
  ) THEN
    ALTER TABLE "strategy_definitions"
      ADD CONSTRAINT "strategy_definitions_forked_from_id_fkey"
      FOREIGN KEY ("forked_from_id") REFERENCES "strategy_definitions"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

INSERT INTO "strategy_definitions" (
  "id", "slug", "owner_address", "name", "summary", "thesis", "family", "params",
  "tags", "source", "visibility", "status", "version", "competition_seat_id",
  "published_at", "created_at", "updated_at"
)
SELECT
  'seatdef-' || s."id",
  CASE
    WHEN s."owner_address" = 'platform'
      THEN COALESCE(NULLIF(regexp_replace(lower(s."name"), '[^a-z0-9]+', '-', 'g'), ''), 'strategy')
    ELSE 'seat-' || substr(md5(s."id"), 1, 12)
  END,
  s."owner_address",
  s."name",
  COALESCE(NULLIF(left(s."rationale", 280), ''), 'Competition seat · ' || s."family"),
  NULLIF(s."params"->>'hypothesis', ''),
  s."family",
  s."params" - 'label' - 'hypothesis' - 'confidence',
  ARRAY['competition', s."family"],
  'competition',
  CASE WHEN s."owner_address" = 'platform' THEN 'public' ELSE 'private' END,
  'active',
  1,
  s."id",
  CASE WHEN s."owner_address" = 'platform' THEN s."created_at" ELSE NULL END,
  s."created_at",
  s."updated_at"
FROM "strategy_competition_seats" s
WHERE NOT EXISTS (
  SELECT 1 FROM "strategy_definitions" d WHERE d."competition_seat_id" = s."id"
)
ON CONFLICT DO NOTHING;
