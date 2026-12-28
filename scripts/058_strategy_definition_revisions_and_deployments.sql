-- 058_strategy_definition_revisions_and_deployments.sql
-- P2: versioned definition history + link paper deployments to definitions.
-- Additive only: no changes to trade_records, order execution or ledger semantics.

CREATE TABLE IF NOT EXISTS "strategy_definition_revisions" (
  "id" TEXT NOT NULL,
  "definition_id" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "name" TEXT NOT NULL,
  "summary" TEXT,
  "thesis" TEXT,
  "family" TEXT NOT NULL,
  "params" JSONB NOT NULL,
  "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "changed_by" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "strategy_definition_revisions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "strategy_definition_revisions_definition_id_version_key"
  ON "strategy_definition_revisions"("definition_id", "version");
CREATE INDEX IF NOT EXISTS "strategy_definition_revisions_definition_id_created_at_idx"
  ON "strategy_definition_revisions"("definition_id", "created_at");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'strategy_definition_revisions_definition_id_fkey'
  ) THEN
    ALTER TABLE "strategy_definition_revisions"
      ADD CONSTRAINT "strategy_definition_revisions_definition_id_fkey"
      FOREIGN KEY ("definition_id") REFERENCES "strategy_definitions"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- Seed one revision per existing definition at its current version.
INSERT INTO "strategy_definition_revisions" (
  "id", "definition_id", "version", "name", "summary", "thesis", "family", "params",
  "tags", "changed_by", "created_at"
)
SELECT
  'rev-' || d."id" || '-' || d."version",
  d."id",
  d."version",
  d."name",
  d."summary",
  d."thesis",
  d."family",
  d."params",
  d."tags",
  d."owner_address",
  d."created_at"
FROM "strategy_definitions" d
WHERE NOT EXISTS (
  SELECT 1 FROM "strategy_definition_revisions" r
  WHERE r."definition_id" = d."id" AND r."version" = d."version"
)
ON CONFLICT DO NOTHING;

ALTER TABLE "strategy_deployments"
  ADD COLUMN IF NOT EXISTS "definition_id" TEXT,
  ADD COLUMN IF NOT EXISTS "definition_version" INTEGER;

CREATE INDEX IF NOT EXISTS "strategy_deployments_definition_id_idx"
  ON "strategy_deployments"("definition_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'strategy_deployments_definition_id_fkey'
  ) THEN
    ALTER TABLE "strategy_deployments"
      ADD CONSTRAINT "strategy_deployments_definition_id_fkey"
      FOREIGN KEY ("definition_id") REFERENCES "strategy_definitions"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
