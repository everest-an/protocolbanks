-- Isolated paper-only ledger. Apply only to a dedicated paper database.
BEGIN;
CREATE SCHEMA paper_ledger;
CREATE TABLE paper_ledger.accounts (
  id text PRIMARY KEY CHECK (id <> ''),
  owner_id text NOT NULL CHECK (owner_id <> ''),
  mode text NOT NULL DEFAULT 'paper' CHECK (mode = 'paper'),
  usdt_units bigint NOT NULL CHECK (usdt_units >= 0),
  btc_units bigint NOT NULL CHECK (btc_units >= 0)
);
CREATE TABLE paper_ledger.fills (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_id text NOT NULL REFERENCES paper_ledger.accounts(id),
  venue text NOT NULL CHECK (venue <> ''),
  venue_account text NOT NULL CHECK (venue_account <> ''),
  external_fill_id text NOT NULL CHECK (external_fill_id <> ''),
  side text NOT NULL CHECK (side IN ('buy','sell')),
  btc_units bigint NOT NULL CHECK (btc_units > 0),
  usdt_units bigint NOT NULL CHECK (usdt_units > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (venue, venue_account, external_fill_id)
);
CREATE TABLE paper_ledger.entries (
  fill_id bigint NOT NULL REFERENCES paper_ledger.fills(id),
  asset text NOT NULL CHECK (asset IN ('BTC','USDT')),
  book text NOT NULL CHECK (book IN ('customer','paper_clearing')),
  delta_units bigint NOT NULL CHECK (delta_units <> 0),
  PRIMARY KEY (fill_id, asset, book)
);
CREATE FUNCTION paper_ledger.create_account(p_owner text, p_account text, p_usdt bigint, p_btc bigint)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO paper_ledger.accounts(id, owner_id, usdt_units, btc_units)
  VALUES (p_account, p_owner, p_usdt, p_btc);
END $$;
CREATE FUNCTION paper_ledger.record_fill(p_owner text, p_account text, p_venue text, p_venue_account text, p_external_fill text, p_side text, p_btc bigint, p_usdt bigint)
RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE a paper_ledger.accounts%ROWTYPE; f paper_ledger.fills%ROWTYPE; btc_delta bigint; usdt_delta bigint;
BEGIN
  IF p_owner IS NULL OR p_owner = '' OR p_account IS NULL OR p_account = '' OR
     p_venue IS NULL OR p_venue = '' OR p_venue_account IS NULL OR p_venue_account = '' OR
     p_external_fill IS NULL OR p_external_fill = '' OR p_side IS NULL OR p_side NOT IN ('buy','sell') OR
     p_btc IS NULL OR p_usdt IS NULL OR p_btc <= 0 OR p_usdt <= 0 THEN
    RAISE EXCEPTION 'invalid paper fill' USING ERRCODE = '23514';
  END IF;
  SELECT * INTO a FROM paper_ledger.accounts WHERE id = p_account AND owner_id = p_owner FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'account unavailable' USING ERRCODE = '42501'; END IF;
  INSERT INTO paper_ledger.fills(account_id, venue, venue_account, external_fill_id, side, btc_units, usdt_units)
  VALUES (p_account, p_venue, p_venue_account, p_external_fill, p_side, p_btc, p_usdt)
  ON CONFLICT (venue, venue_account, external_fill_id) DO NOTHING RETURNING * INTO f;
  IF NOT FOUND THEN
    SELECT * INTO f FROM paper_ledger.fills WHERE venue = p_venue AND venue_account = p_venue_account AND external_fill_id = p_external_fill;
    IF f.account_id <> p_account OR f.side <> p_side OR f.btc_units <> p_btc OR f.usdt_units <> p_usdt THEN
      RAISE EXCEPTION 'fill identity conflict' USING ERRCODE = '23505';
    END IF;
    RETURN f.id;
  END IF;
  btc_delta := CASE WHEN p_side = 'buy' THEN p_btc ELSE -p_btc END;
  usdt_delta := CASE WHEN p_side = 'buy' THEN -p_usdt ELSE p_usdt END;
  UPDATE paper_ledger.accounts SET btc_units = btc_units + btc_delta, usdt_units = usdt_units + usdt_delta WHERE id = p_account;
  INSERT INTO paper_ledger.entries(fill_id, asset, book, delta_units) VALUES
    (f.id, 'BTC', 'customer', btc_delta), (f.id, 'BTC', 'paper_clearing', -btc_delta),
    (f.id, 'USDT', 'customer', usdt_delta), (f.id, 'USDT', 'paper_clearing', -usdt_delta);
  RETURN f.id;
END $$;
COMMIT;
