\set ON_ERROR_STOP on
SELECT paper_ledger.create_account('alice', 'alice-account', 1000000000, 0);
SELECT paper_ledger.create_account('bob', 'bob-account', 1000000000, 0);
SELECT paper_ledger.record_fill('alice', 'alice-account', 'sim', 'venue-account', 'fill-1', 'buy', 100000, 100000000);
DO $$ BEGIN
  IF (SELECT usdt_units FROM paper_ledger.accounts WHERE id='alice-account') <> 900000000 OR
     (SELECT btc_units FROM paper_ledger.accounts WHERE id='alice-account') <> 100000 THEN
    RAISE EXCEPTION 'incorrect exact balances';
  END IF;
  IF EXISTS (SELECT 1 FROM paper_ledger.entries GROUP BY fill_id, asset HAVING sum(delta_units) <> 0) THEN
    RAISE EXCEPTION 'unbalanced entries';
  END IF;
END $$;
SELECT paper_ledger.record_fill('alice', 'alice-account', 'sim', 'venue-account', 'fill-1', 'buy', 100000, 100000000);
DO $$ BEGIN
  IF (SELECT count(*) FROM paper_ledger.entries) <> 4 THEN RAISE EXCEPTION 'duplicate posted'; END IF;
  BEGIN
    PERFORM paper_ledger.record_fill('alice', 'alice-account', 'sim', 'venue-account', 'fill-1', 'buy', 100001, 100000000);
    RAISE EXCEPTION 'conflict accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN
    PERFORM paper_ledger.record_fill('bob', 'alice-account', 'sim', 'other', 'fill-2', 'buy', 1, 1);
    RAISE EXCEPTION 'cross-owner accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM paper_ledger.record_fill('alice', 'alice-account', 'sim', 'other', 'fill-3', 'sell', 100001, 1);
    RAISE EXCEPTION 'short sale accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  IF (SELECT count(*) FROM paper_ledger.fills) <> 1 THEN RAISE EXCEPTION 'failed fill persisted'; END IF;
END $$;
