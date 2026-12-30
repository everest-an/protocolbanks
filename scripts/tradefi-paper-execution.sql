-- Isolated paper execution slice. Apply after tradefi-budget.sql, tradefi-follows.sql and paper-ledger-b3.sql.
-- All quantities and fees are integer units: USDT 1e-6, BTC 1e-8.
-- No HTTP, network, venue, or real-money integration is present in this slice.
BEGIN;
-- FAIL CLOSED: incomplete prototype; never apply or connect to HTTP.
DO $$ BEGIN RAISE EXCEPTION 'PAPER_EXECUTION_UNSAFE_DRAFT: implementation not validated'; END $$;
CREATE SCHEMA tradefi_execution;

CREATE TABLE tradefi_execution.follow_accounts (
  follow_id text PRIMARY KEY REFERENCES tradefi_budget.follows(id),
  account_id text NOT NULL UNIQUE REFERENCES paper_ledger.accounts(id),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE tradefi_execution.orders (
  id text PRIMARY KEY CHECK (length(btrim(id)) > 0),
  follow_id text NOT NULL REFERENCES tradefi_budget.follows(id),
  owner_id text NOT NULL CHECK (length(btrim(owner_id)) > 0),
  signal_id text NOT NULL CHECK (length(btrim(signal_id)) > 0),
  signal_sequence bigint NOT NULL CHECK (signal_sequence > 0),
  side text NOT NULL CHECK (side IN ('buy','sell')),
  price_units bigint NOT NULL CHECK (price_units > 0),
  target_btc_units bigint NOT NULL CHECK (target_btc_units > 0),
  budget_units bigint NOT NULL CHECK (budget_units > 0),
  fee_bps integer NOT NULL CHECK (fee_bps BETWEEN 0 AND 10000),
  filled_btc_units bigint NOT NULL DEFAULT 0 CHECK (filled_btc_units >= 0),
  filled_gross_usdt_units bigint NOT NULL DEFAULT 0 CHECK (filled_gross_usdt_units >= 0),
  fee_units bigint NOT NULL DEFAULT 0 CHECK (fee_units >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','open','partial','filled','cancelled','rejected','unknown')),
  mode text NOT NULL DEFAULT 'paper' CHECK (mode = 'paper'),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (follow_id, signal_id, signal_sequence),
  CHECK (filled_btc_units <= target_btc_units),
  CHECK (filled_gross_usdt_units <= budget_units)
);

CREATE TABLE tradefi_execution.fills (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id text NOT NULL REFERENCES tradefi_execution.orders(id),
  follow_id text NOT NULL REFERENCES tradefi_budget.follows(id),
  owner_id text NOT NULL CHECK (length(btrim(owner_id)) > 0),
  venue text NOT NULL CHECK (length(btrim(venue)) > 0),
  venue_account text NOT NULL CHECK (length(btrim(venue_account)) > 0),
  external_fill_id text NOT NULL CHECK (length(btrim(external_fill_id)) > 0),
  side text NOT NULL CHECK (side IN ('buy','sell')),
  btc_units bigint NOT NULL CHECK (btc_units > 0),
  gross_usdt_units bigint NOT NULL CHECK (gross_usdt_units > 0),
  fee_units bigint NOT NULL CHECK (fee_units >= 0),
  net_usdt_units bigint NOT NULL CHECK (net_usdt_units > 0),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (venue, venue_account, external_fill_id),
  UNIQUE (order_id, external_fill_id)
);

CREATE TABLE tradefi_execution.fee_ledger (
  fill_id bigint PRIMARY KEY REFERENCES tradefi_execution.fills(id),
  asset text NOT NULL DEFAULT 'USDT' CHECK (asset = 'USDT'),
  fee_units bigint NOT NULL CHECK (fee_units >= 0),
  mode text NOT NULL DEFAULT 'paper' CHECK (mode = 'paper'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE OR REPLACE FUNCTION tradefi_execution.bind_follow(p_follow_id text, p_account_id text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, tradefi_execution, tradefi_budget, paper_ledger AS $$
DECLARE subject text := nullif(current_setting('tradefi.subject', true), '');
BEGIN
  IF subject IS NULL THEN RAISE EXCEPTION 'authenticated subject required' USING ERRCODE='42501'; END IF;
  IF NOT EXISTS (SELECT 1 FROM tradefi_budget.follows WHERE id=p_follow_id AND owner_id=subject) THEN
    RAISE EXCEPTION 'follow unavailable' USING ERRCODE='42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM paper_ledger.accounts WHERE id=p_account_id AND owner_id=subject AND mode='paper') THEN
    RAISE EXCEPTION 'account unavailable' USING ERRCODE='42501';
  END IF;
  INSERT INTO tradefi_execution.follow_accounts(follow_id, account_id)
  VALUES (p_follow_id, p_account_id)
  ON CONFLICT (follow_id) DO UPDATE SET account_id=excluded.account_id
  WHERE tradefi_execution.follow_accounts.account_id=excluded.account_id;
END $$;

CREATE OR REPLACE FUNCTION tradefi_execution.place_order(
  p_follow_id text, p_order_id text, p_signal_id text, p_sequence bigint,
  p_side text, p_price_units bigint, p_target_btc_units bigint,
  p_budget_units bigint, p_fee_bps integer
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, tradefi_execution, tradefi_budget, paper_ledger AS $$
DECLARE subject text := nullif(current_setting('tradefi.subject', true), '');
DECLARE f tradefi_budget.follows%ROWTYPE; existing tradefi_execution.orders%ROWTYPE;
DECLARE account_id text; account_cash bigint; reserved bigint;
BEGIN
  IF subject IS NULL THEN RAISE EXCEPTION 'authenticated subject required' USING ERRCODE='42501'; END IF;
  IF p_side NOT IN ('buy','sell') OR p_price_units <= 0 OR p_target_btc_units <= 0 OR p_budget_units <= 0
     OR p_fee_bps < 0 OR p_fee_bps > 10000 THEN RAISE EXCEPTION 'invalid paper order' USING ERRCODE='23514'; END IF;
  SELECT * INTO f FROM tradefi_budget.follows WHERE id=p_follow_id AND owner_id=subject FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'follow unavailable' USING ERRCODE='42501'; END IF;
  SELECT * INTO existing FROM tradefi_execution.orders WHERE id=p_order_id;
  IF FOUND THEN
    IF existing.follow_id<>p_follow_id OR existing.signal_id<>p_signal_id OR existing.signal_sequence<>p_sequence
       OR existing.side<>p_side OR existing.price_units<>p_price_units OR existing.target_btc_units<>p_target_btc_units
       OR existing.budget_units<>p_budget_units OR existing.fee_bps<>p_fee_bps THEN
      RAISE EXCEPTION 'order identity conflict' USING ERRCODE='23505';
    END IF;
    RETURN p_order_id;
  END IF;
  SELECT fa.account_id INTO account_id FROM tradefi_execution.follow_accounts AS fa WHERE fa.follow_id=p_follow_id;
  IF account_id IS NULL THEN RAISE EXCEPTION 'follow account unavailable' USING ERRCODE='42501'; END IF;
  SELECT pa.usdt_units INTO account_cash FROM paper_ledger.accounts AS pa WHERE pa.id=account_id FOR UPDATE;
  SELECT coalesce(sum(budget_units),0) INTO reserved FROM tradefi_execution.orders
    WHERE follow_id=p_follow_id AND status IN ('pending','open','partial') AND id<>p_order_id;
  IF p_budget_units + reserved > f.budget * 1000000::numeric THEN
    RAISE EXCEPTION 'paper budget exceeded' USING ERRCODE='23514';
  END IF;
  IF p_side='buy' AND p_budget_units > account_cash THEN RAISE EXCEPTION 'paper cash exceeded' USING ERRCODE='23514'; END IF;
  INSERT INTO tradefi_execution.orders(id,follow_id,owner_id,signal_id,signal_sequence,side,price_units,target_btc_units,budget_units,fee_bps,status)
  VALUES(p_order_id,p_follow_id,subject,p_signal_id,p_sequence,p_side,p_price_units,p_target_btc_units,p_budget_units,p_fee_bps,'open');
  RETURN p_order_id;
END $$;

CREATE OR REPLACE FUNCTION tradefi_execution.record_fill(
  p_follow_id text, p_order_id text, p_venue text, p_venue_account text,
  p_external_fill_id text, p_btc_units bigint, p_gross_usdt_units bigint, p_fee_units bigint
) RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, tradefi_execution, tradefi_budget, paper_ledger AS $$
DECLARE subject text := nullif(current_setting('tradefi.subject', true), '');
DECLARE o tradefi_execution.orders%ROWTYPE; prior tradefi_execution.fills%ROWTYPE; new_id bigint;
DECLARE account_id text; net bigint;
BEGIN
  IF subject IS NULL THEN RAISE EXCEPTION 'authenticated subject required' USING ERRCODE='42501'; END IF;
  IF p_btc_units <= 0 OR p_gross_usdt_units <= 0 OR p_fee_units < 0 OR p_fee_units >= p_gross_usdt_units THEN
    RAISE EXCEPTION 'invalid paper fill' USING ERRCODE='23514';
  END IF;
  SELECT * INTO o FROM tradefi_execution.orders WHERE id=p_order_id AND follow_id=p_follow_id AND owner_id=subject FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'order unavailable' USING ERRCODE='42501'; END IF;
  SELECT * INTO prior FROM tradefi_execution.fills WHERE venue=p_venue AND venue_account=p_venue_account AND external_fill_id=p_external_fill_id;
  IF FOUND THEN
    IF prior.order_id<>p_order_id OR prior.follow_id<>p_follow_id OR prior.btc_units<>p_btc_units
       OR prior.gross_usdt_units<>p_gross_usdt_units OR prior.fee_units<>p_fee_units THEN
      RAISE EXCEPTION 'fill identity conflict' USING ERRCODE='23505';
    END IF;
    RETURN prior.id;
  END IF;
  IF o.filled_btc_units + p_btc_units > o.target_btc_units
     OR o.filled_gross_usdt_units + p_gross_usdt_units + p_fee_units > o.budget_units THEN
    RAISE EXCEPTION 'fill exceeds order' USING ERRCODE='23514';
  END IF;
  SELECT fa.account_id INTO account_id FROM tradefi_execution.follow_accounts AS fa WHERE fa.follow_id=p_follow_id;
  IF account_id IS NULL THEN RAISE EXCEPTION 'follow account unavailable' USING ERRCODE='42501'; END IF;
  net := p_gross_usdt_units - p_fee_units;
  INSERT INTO tradefi_execution.fills(order_id,follow_id,owner_id,venue,venue_account,external_fill_id,side,btc_units,gross_usdt_units,fee_units,net_usdt_units)
  VALUES(p_order_id,p_follow_id,subject,p_venue,p_venue_account,p_external_fill_id,o.side,p_btc_units,p_gross_usdt_units,p_fee_units,net)
  RETURNING id INTO new_id;
  PERFORM paper_ledger.record_fill(subject,account_id,p_venue,p_venue_account,p_external_fill_id,o.side,p_btc_units,
    CASE WHEN o.side='buy' THEN p_gross_usdt_units+p_fee_units ELSE net END);
  INSERT INTO tradefi_execution.fee_ledger(fill_id,fee_units) VALUES(new_id,p_fee_units);
  UPDATE tradefi_execution.orders SET filled_btc_units=filled_btc_units+p_btc_units,
    filled_gross_usdt_units=filled_gross_usdt_units+p_gross_usdt_units,
    fee_units=fee_units+p_fee_units,
    status=CASE WHEN filled_btc_units+p_btc_units=target_btc_units THEN 'filled' ELSE 'partial' END,
    version=version+1,updated_at=clock_timestamp() WHERE id=p_order_id;
  RETURN new_id;
END $$;

REVOKE ALL ON SCHEMA tradefi_execution FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA tradefi_execution FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA tradefi_execution FROM PUBLIC;
GRANT USAGE ON SCHEMA tradefi_execution TO PUBLIC;
GRANT EXECUTE ON FUNCTION tradefi_execution.bind_follow(text,text), tradefi_execution.place_order(text,text,text,bigint,text,bigint,bigint,bigint,integer), tradefi_execution.record_fill(text,text,text,text,text,bigint,bigint,bigint) TO PUBLIC;
COMMIT;
