\set ON_ERROR_STOP on
SELECT paper_ledger.create_account('fee-owner','fee-account',1000000000,0);
SELECT paper_ledger.record_fill('fee-owner','fee-account','sim','fee-venue','partial-a','buy',40000,40008000);
SELECT paper_ledger.record_fill('fee-owner','fee-account','sim','fee-venue','partial-b','buy',60000,60012000);
DO $$ BEGIN
 IF (SELECT usdt_units FROM paper_ledger.accounts WHERE id='fee-account') <> 899980000 OR (SELECT btc_units FROM paper_ledger.accounts WHERE id='fee-account') <> 100000 THEN RAISE EXCEPTION 'partial sums mismatch'; END IF;
 IF EXISTS (SELECT 1 FROM paper_ledger.entries GROUP BY fill_id,asset HAVING sum(delta_units) <> 0) THEN RAISE EXCEPTION 'unbalanced'; END IF;
END $$;
DO $$ BEGIN
 FOR i IN 1..10 LOOP
  PERFORM paper_ledger.record_fill('fee-owner','fee-account','sim','fee-venue','partial-a','buy',40000,40008000);
 END LOOP;
 IF (SELECT count(*) FROM paper_ledger.fills WHERE venue_account='fee-venue') <> 2 OR (SELECT usdt_units FROM paper_ledger.accounts WHERE id='fee-account') <> 899980000 OR (SELECT btc_units FROM paper_ledger.accounts WHERE id='fee-account') <> 100000 THEN RAISE EXCEPTION 'duplicate changed state'; END IF;
 BEGIN
  PERFORM paper_ledger.record_fill('fee-owner','fee-account','sim','fee-venue','partial-a','buy',40000,40008001);
  RAISE EXCEPTION 'conflicting callback accepted';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 IF (SELECT count(*) FROM paper_ledger.fills WHERE venue_account='fee-venue') <> 2 OR (SELECT usdt_units FROM paper_ledger.accounts WHERE id='fee-account') <> 899980000 THEN RAISE EXCEPTION 'conflicting callback changed state'; END IF;
 BEGIN
  PERFORM paper_ledger.record_fill('other-owner','fee-account','sim','fee-venue','cross-owner','buy',1,1);
  RAISE EXCEPTION 'cross-owner fill accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF (SELECT count(*) FROM paper_ledger.fills WHERE venue_account='fee-venue') <> 2 OR (SELECT btc_units FROM paper_ledger.accounts WHERE id='fee-account') <> 100000 THEN RAISE EXCEPTION 'cross-owner callback changed state'; END IF;
END $$;
SELECT paper_ledger.record_fill('fee-owner','fee-account','sim','fee-venue','invalid-fee','buy',40000,40000000);
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM paper_ledger.fills WHERE external_fill_id='invalid-fee' AND usdt_units=40000000) THEN RAISE EXCEPTION 'counterexample not reproduced'; END IF;
 IF EXISTS (SELECT 1 FROM paper_ledger.entries GROUP BY fill_id,asset HAVING sum(delta_units) <> 0) THEN RAISE EXCEPTION 'unbalanced'; END IF;
END $$;
SELECT 'COUNTEREXAMPLE: zero-fee net accepted despite expected 8000 fee units; balanced ledger alone cannot validate fee' AS finding;
