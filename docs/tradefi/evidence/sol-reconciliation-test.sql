\set ON_ERROR_STOP on
SELECT paper_ledger.create_account('recon-owner','recon-account',1000000000,0);
SELECT paper_sim.register_quote('recon-quote',100000000000,'fixture:recon','2026-12-29T00:00:00Z');
SELECT paper_sim.create_order('recon-order','recon-owner','recon-account','recon-quote','buy',100000);
SELECT paper_sim.record_fill('recon-order','recon-quote','recon-fill',40000);
DO $$ BEGIN
 IF to_regclass('paper_sim.reconciliation') IS NULL THEN RAISE EXCEPTION 'RECONCILIATION_VIEW_MISSING'; END IF;
 IF (SELECT status FROM paper_sim.reconciliation WHERE external_fill_id='recon-fill') <> 'OK' THEN RAISE EXCEPTION 'positive mapping failed'; END IF;
 IF (SELECT usdt_units FROM paper_sim.reconciliation_balances WHERE account_id='recon-account') <> 959992000 THEN RAISE EXCEPTION 'balance mismatch'; END IF;
 IF (SELECT customer_usdt FROM paper_sim.reconciliation WHERE external_fill_id='recon-fill') <> -40008000 OR (SELECT fee_usdt FROM paper_sim.reconciliation WHERE external_fill_id='recon-fill') <> 8000 THEN RAISE EXCEPTION 'journal mismatch'; END IF;
END $$;
SELECT paper_ledger.record_fill('recon-owner','recon-account','legacy','legacy-venue','legacy-unmapped','buy',1,1);
DO $$ BEGIN
 IF (SELECT status FROM paper_sim.reconciliation WHERE external_fill_id='legacy-unmapped') <> 'UNMAPPED' THEN RAISE EXCEPTION 'unmapped not reported'; END IF;
END $$;
UPDATE paper_sim.journal SET delta_units=delta_units+1 WHERE fill_id=(SELECT id FROM paper_sim.fills WHERE external_id='recon-fill') AND asset='USDT' AND book='fee_revenue';
DO $$ BEGIN
 IF (SELECT status FROM paper_sim.reconciliation WHERE external_fill_id='recon-fill') <> 'AMOUNT_MISMATCH' THEN RAISE EXCEPTION 'amount mismatch not reported'; END IF;
END $$;
UPDATE paper_sim.journal SET delta_units=delta_units-1 WHERE fill_id=(SELECT id FROM paper_sim.fills WHERE external_id='recon-fill') AND asset='USDT' AND book='fee_revenue';
DO $$ BEGIN
 BEGIN
  INSERT INTO paper_sim.fills(order_id,external_id,quote_id,quantity,price_units,gross_units,fee_units,ledger_fill_id)
  SELECT order_id,'duplicate-map',quote_id,quantity,price_units,gross_units,fee_units,ledger_fill_id FROM paper_sim.fills WHERE external_id='recon-fill';
  RAISE EXCEPTION 'duplicate mapping accepted';
 EXCEPTION WHEN unique_violation THEN NULL; END;
END $$;
BEGIN;
ALTER TABLE paper_sim.fills DROP CONSTRAINT fills_ledger_fill_id_key;
INSERT INTO paper_sim.fills(order_id,external_id,quote_id,quantity,price_units,gross_units,fee_units,ledger_fill_id)
SELECT order_id,'duplicate-map-fixture',quote_id,quantity,price_units,gross_units,fee_units,ledger_fill_id FROM paper_sim.fills WHERE external_id='recon-fill';
DO $$ BEGIN
 IF (SELECT status FROM paper_sim.reconciliation WHERE external_fill_id='recon-fill') <> 'DUPLICATE_MAPPING' THEN RAISE EXCEPTION 'duplicate mapping not reported'; END IF;
 IF (SELECT count(*) FROM paper_sim.reconciliation WHERE external_fill_id='recon-fill') <> 1 THEN RAISE EXCEPTION 'duplicate mapping doubled rows'; END IF;
END $$;
ROLLBACK;
SELECT 'PASS positive, unmapped, mismatch, duplicate rejection and detection' AS result;
