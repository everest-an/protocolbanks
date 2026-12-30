-- Isolated paper market feed. Trusted sim engine registers ticks server-side;
-- HTTP clients never submit prices or amounts.
BEGIN;
CREATE TABLE paper_sim.market_ticks (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  price_units bigint NOT NULL CHECK (price_units > 0),
  observed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
-- ACL statement omitted: Prisma Postgres restricted superuser cannot GRANT/REVOKE; runtime is schema owner.
COMMIT;
