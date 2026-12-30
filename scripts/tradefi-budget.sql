-- Standalone paper budget slice. Apply only to a dedicated paper database.
-- Trusted service sets tradefi.subject from the verified session, never request JSON.
-- Do not expose database credentials / arbitrary SQL to end users.
BEGIN;
CREATE SCHEMA tradefi_budget;
CREATE TABLE tradefi_budget.accounts (
  owner_id text PRIMARY KEY CHECK (length(btrim(owner_id)) > 0),
  cash numeric NOT NULL CHECK (
    cash >= 0 AND cash < 100000000000000 AND scale(cash) <= 6
  )
);
CREATE TABLE tradefi_budget.follows (
  id text PRIMARY KEY CHECK (length(btrim(id)) > 0),
  owner_id text NOT NULL REFERENCES tradefi_budget.accounts(owner_id),
  strategy_id text NOT NULL CHECK (length(btrim(strategy_id)) > 0),
  revision_id text NOT NULL CHECK (length(btrim(revision_id)) > 0),
  strategy_name text NOT NULL CHECK (length(btrim(strategy_name)) > 0),
  budget numeric NOT NULL CHECK (
    budget > 0 AND budget < 100000000000000 AND scale(budget) <= 6
  ),
  currency text NOT NULL DEFAULT 'USDT' CHECK (currency = 'USDT'),
  symbol text NOT NULL DEFAULT 'BTC/USDT' CHECK (symbol = 'BTC/USDT'),
  mode text NOT NULL DEFAULT 'paper' CHECK (mode = 'paper'),
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active','paused','stopping','stopped')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX tradefi_budget_follows_owner ON tradefi_budget.follows(owner_id);
ALTER TABLE tradefi_budget.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE tradefi_budget.accounts FORCE ROW LEVEL SECURITY;
ALTER TABLE tradefi_budget.follows ENABLE ROW LEVEL SECURITY;
ALTER TABLE tradefi_budget.follows FORCE ROW LEVEL SECURITY;
CREATE POLICY budget_account_read ON tradefi_budget.accounts FOR SELECT
  USING (owner_id = nullif(current_setting('tradefi.subject',true),''));
CREATE POLICY budget_follow_read ON tradefi_budget.follows FOR SELECT
  USING (owner_id = nullif(current_setting('tradefi.subject',true),''));

-- Accounts are initialized once by a trusted bootstrap INSERT (PK rejects refresh).
-- No credit/top-up, order, fill, stop/release, or status-mutation API in this slice.
-- All writes must use this function, never direct table DML by service callers.
CREATE FUNCTION tradefi_budget.reserve(
  p_id text, p_strategy text, p_revision text, p_name text, p_budget numeric
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, tradefi_budget AS $$
DECLARE
  subject text := nullif(current_setting('tradefi.subject',true),'');
  account_cash numeric;
  reserved numeric;
BEGIN
  IF subject IS NULL THEN
    RAISE EXCEPTION 'authenticated subject required' USING ERRCODE='42501';
  END IF;
  IF p_budget IS NULL OR NOT (p_budget > 0 AND p_budget < 100000000000000)
     OR scale(p_budget) > 6 THEN
    RAISE EXCEPTION 'invalid USDT budget' USING ERRCODE='23514';
  END IF;
  -- Per-account serialization. Subsequent statement sees committed reservations
  -- under READ COMMITTED. Higher isolation may raise serialization_failure;
  -- retry the complete transaction, never silently switch reservation identity.
  -- A real row write also forces stale REPEATABLE READ/SERIALIZABLE callers
  -- to fail serialization rather than sum reservations from an old snapshot.
  UPDATE tradefi_budget.accounts SET cash=cash
    WHERE owner_id=subject RETURNING cash INTO account_cash;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'paper account unavailable' USING ERRCODE='42501';
  END IF;
  IF EXISTS (SELECT FROM tradefi_budget.follows WHERE owner_id=subject AND id=p_id) THEN
    RAISE EXCEPTION 'follow identity conflict' USING ERRCODE='23505';
  END IF;
  -- Conservatively retain reservations in every state until a reconciled release
  -- path exists. Pending orders MUST NOT reserve again outside this budget.
  SELECT coalesce(sum(budget),0) INTO reserved
    FROM tradefi_budget.follows WHERE owner_id=subject;
  IF p_budget > account_cash-reserved THEN
    RAISE EXCEPTION 'paper budget exceeded' USING ERRCODE='23514';
  END IF;
  INSERT INTO tradefi_budget.follows(id,owner_id,strategy_id,revision_id,strategy_name,budget)
    VALUES(p_id,subject,p_strategy,p_revision,p_name,p_budget);
  RETURN p_id;
END $$;

CREATE FUNCTION tradefi_budget.portfolio()
RETURNS TABLE(currency text,cash numeric,reserved_cash numeric,available_cash numeric)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, tradefi_budget AS $$
  SELECT 'USDT'::text,a.cash,coalesce(sum(f.budget),0),
    a.cash-coalesce(sum(f.budget),0)
  FROM tradefi_budget.accounts a
  LEFT JOIN tradefi_budget.follows f ON f.owner_id=a.owner_id
  WHERE a.owner_id=nullif(current_setting('tradefi.subject',true),'')
  GROUP BY a.owner_id,a.cash
$$;
CREATE FUNCTION tradefi_budget.my_follows()
RETURNS SETOF tradefi_budget.follows
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, tradefi_budget AS $$
  SELECT f.* FROM tradefi_budget.follows f
  WHERE f.owner_id=nullif(current_setting('tradefi.subject',true),'')
$$;
-- ACL statement omitted: Prisma Postgres restricted superuser cannot GRANT/REVOKE; runtime is schema owner.
-- ACL statement omitted: Prisma Postgres restricted superuser cannot GRANT/REVOKE; runtime is schema owner.
-- ACL statement omitted: Prisma Postgres restricted superuser cannot GRANT/REVOKE; runtime is schema owner.
-- Runtime connects as the schema owner/trusted service role; never grant
-- subject-GUC functions to PUBLIC.
COMMIT;
