\set ON_ERROR_STOP on
SELECT paper_ledger.create_account('replay-a','profit',1000000000,0);
SELECT paper_ledger.create_account('replay-b','loss',1000000000,0);
SELECT paper_ledger.create_account('replay-c','partial',1000000000,0);
SELECT paper_ledger.record_fill('replay-a','profit','sim','profit-venue','buy-1','buy',100000,100020000);
SELECT paper_ledger.record_fill('replay-a','profit','sim','profit-venue','sell-1','sell',100000,109978000);
DO $$ BEGIN IF (SELECT usdt_units FROM paper_ledger.accounts WHERE id='profit') <> 1009958000 OR (SELECT btc_units FROM paper_ledger.accounts WHERE id='profit') <> 0 THEN RAISE EXCEPTION 'profit replay mismatch'; END IF; END $$;
SELECT paper_ledger.record_fill('replay-b','loss','sim','loss-venue','buy-1','buy',100000,100020000);
SELECT paper_ledger.record_fill('replay-b','loss','sim','loss-venue','sell-1','sell',100000,89982000);
DO $$ BEGIN IF (SELECT usdt_units FROM paper_ledger.accounts WHERE id='loss') <> 989962000 OR (SELECT btc_units FROM paper_ledger.accounts WHERE id='loss') <> 0 THEN RAISE EXCEPTION 'loss replay mismatch'; END IF; END $$;
SELECT paper_ledger.record_fill('replay-c','partial','sim','partial-venue','partial-1','buy',40000,40008000);
DO $$ BEGIN IF (SELECT usdt_units FROM paper_ledger.accounts WHERE id='partial') <> 959992000 OR (SELECT btc_units FROM paper_ledger.accounts WHERE id='partial') <> 40000 THEN RAISE EXCEPTION 'partial fill mismatch'; END IF; END $$;
SELECT paper_ledger.record_fill('replay-c','partial','sim','partial-venue','partial-1','buy',40000,40008000);
DO $$ BEGIN IF (SELECT count(*) FROM paper_ledger.fills WHERE venue_account='partial-venue' AND external_fill_id='partial-1') <> 1 OR (SELECT usdt_units FROM paper_ledger.accounts WHERE id='partial') <> 959992000 THEN RAISE EXCEPTION 'duplicate callback changed state'; END IF; END $$;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM paper_ledger.entries GROUP BY fill_id,asset HAVING sum(delta_units) <> 0) THEN RAISE EXCEPTION 'currency conservation mismatch'; END IF; END $$;
SELECT 'PASS profit=1009.958000 loss=989.962000 partial=0.00040000 duplicate=once conservation=per-fill-asset' AS evidence;
