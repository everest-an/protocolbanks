-- 046_strategy_candidates.sql
-- Public strategy catalog for the Strategy Lab. Discovery stores provenance
-- and metadata only; code is never cloned or executed from this table.

CREATE TABLE IF NOT EXISTS "strategy_candidates" (
  "id" TEXT NOT NULL,
  "source_key" TEXT NOT NULL,
  "source_type" TEXT NOT NULL DEFAULT 'github',
  "source_url" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "summary" TEXT,
  "license" TEXT DEFAULT 'NOASSERTION',
  "stars" INTEGER,
  "language" TEXT,
  "strategy_type" TEXT NOT NULL DEFAULT 'code',
  "status" TEXT NOT NULL DEFAULT 'discovered',
  "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "submitted_by" TEXT,
  "metadata" JSONB,
  "discovered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "strategy_candidates_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "strategy_candidates_source_key_key"
  ON "strategy_candidates"("source_key");
CREATE INDEX IF NOT EXISTS "strategy_candidates_status_discovered_at_idx"
  ON "strategy_candidates"("status", "discovered_at");
CREATE INDEX IF NOT EXISTS "strategy_candidates_source_type_idx"
  ON "strategy_candidates"("source_type");

-- This is a public catalog: no tenant-scoped RLS. `submitted_by` is an internal
-- attribution field and is never selected by the public API.
