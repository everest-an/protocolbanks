-- Gate 1: controlled HTTP application entry for the paper simulation ledger.
-- Apply AFTER scripts/paper-ledger-b3.sql and scripts/paper-fee-entry.sql, BEFORE granting app roles.
-- Design: restricted app roles get EXECUTE only on the paper_sim.http_* SECURITY DEFINER wrappers;
-- they keep zero table privileges and no EXECUTE on internal or legacy functions.
-- The trusted HTTP layer sets the per-request GUC tradefi.subject before invoking http_* functions
-- (same trust model as tradefi_execution.bind_follow/place_order/record_fill).
-- record_fill fee semantics are untouched: the wrapper delegates to paper_sim.record_fill,
-- which recomputes gross/fee server-side from the locked quote and paper-v1 fee version.
BEGIN;
-- Close the legacy caller-net bypass: no PUBLIC EXECUTE on any paper_ledger function.
-- ACL statement omitted: Prisma Postgres restricted superuser cannot GRANT/REVOKE; runtime is schema owner.

CREATE OR REPLACE FUNCTION paper_sim.http_create_order(
  p_id text, p_account text, p_quote text, p_side text, p_quantity bigint
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, paper_sim, paper_ledger AS $$
DECLARE subject text := nullif(current_setting('tradefi.subject', true), '');
BEGIN
  IF subject IS NULL THEN
    RAISE EXCEPTION 'authenticated subject required' USING ERRCODE = '42501';
  END IF;
  PERFORM paper_sim.create_order(p_id, subject, p_account, p_quote, p_side, p_quantity);
  RETURN p_id;
END $$;

CREATE OR REPLACE FUNCTION paper_sim.http_record_fill(
  p_order text, p_quote text, p_external text, p_quantity bigint
) RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, paper_sim, paper_ledger AS $$
DECLARE subject text := nullif(current_setting('tradefi.subject', true), '');
DECLARE v_owner text;
BEGIN
  IF subject IS NULL THEN
    RAISE EXCEPTION 'authenticated subject required' USING ERRCODE = '42501';
  END IF;
  SELECT o.owner_id INTO v_owner FROM paper_sim.orders o WHERE o.id = p_order;
  IF NOT FOUND OR v_owner IS DISTINCT FROM subject THEN
    RAISE EXCEPTION 'order unavailable' USING ERRCODE = '42501';
  END IF;
  RETURN paper_sim.record_fill(p_order, p_quote, p_external, p_quantity);
END $$;

-- Wrappers ship with no default privileges; grants are explicit per environment.
-- ACL statement omitted: Prisma Postgres restricted superuser cannot GRANT/REVOKE; runtime is schema owner.
COMMIT;
