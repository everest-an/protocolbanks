-- 047_strategy_tournament.sql
-- Append-only tournament results for the safe strategy DSL. The catalog stays
-- platform-wide and public; no tenant RLS on these rows.

ALTER TABLE "strategy_candidates"
  ADD COLUMN IF NOT EXISTS "best_score" DOUBLE PRECISION;
ALTER TABLE "strategy_candidates"
  ADD COLUMN IF NOT EXISTS "last_evaluated_at" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "strategy_evaluations" (
  "id" TEXT NOT NULL,
  "candidate_id" TEXT NOT NULL,
  "run_id" TEXT NOT NULL,
  "family" TEXT NOT NULL,
  "params" JSONB NOT NULL,
  "window_label" TEXT NOT NULL,
  "window_start" TIMESTAMP(3) NOT NULL,
  "window_end" TIMESTAMP(3) NOT NULL,
  "metrics" JSONB NOT NULL,
  "score" DOUBLE PRECISION NOT NULL,
  "passed" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "strategy_evaluations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "strategy_evaluations_candidate_id_fkey"
    FOREIGN KEY ("candidate_id") REFERENCES "strategy_candidates"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "strategy_evaluations_run_id_idx"
  ON "strategy_evaluations"("run_id");
CREATE INDEX IF NOT EXISTS "strategy_evaluations_candidate_id_created_at_idx"
  ON "strategy_evaluations"("candidate_id", "created_at");
CREATE INDEX IF NOT EXISTS "strategy_evaluations_score_idx"
  ON "strategy_evaluations"("score");
