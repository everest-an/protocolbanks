\set ON_ERROR_STOP on
DO $$ BEGIN IF to_regprocedure('paper_sim.record_fill(text,text,text,bigint)') IS NULL THEN RAISE EXCEPTION 'PAPER_SIM_RECORD_MISSING'; END IF; END $$;
SELECT paper_ledger.create_account('alice','profit',1000000000,0);
SELECT paper_ledger.create_account('bob','loss',1000000000,0);
SELECT paper_ledger.create_account('carol','partial',1000000000,0);
SELECT paper_sim.register_quote('q100',100000000000,'fixture:100', '2026-12-29T00:00:00Z');
SELECT paper_sim.register_quote('q110',110000000000,'fixture:110', '2026-12-29T00:01:00Z');
SELECT paper_sim.register_quote('q90',90000000000,'fixture:90', '2026-12-29T00:01:00Z');
SELECT paper_sim.create_order('profit-buy','alice','profit','q100','buy',100000);
SELECT paper_sim.create_order('profit-sell','alice','profit','q110','sell',100000);
SELECT paper_sim.create_order('loss-buy','bob','loss','q100','buy',100000);
SELECT paper_sim.create_order('loss-sell','bob','loss','q90','sell',100000);
SELECT paper_sim.create_order('partial-buy','carol','partial','q100','buy',100000);
DO $$ BEGIN
 BEGIN UPDATE paper_sim.quotes SET price_units=1 WHERE id='q100'; RAISE EXCEPTION 'quote mutation accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN UPDATE paper_sim.fee_versions SET fee_bps=0 WHERE version='paper-v1'; RAISE EXCEPTION 'fee version mutation accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN UPDATE paper_sim.orders SET fee_bps=0 WHERE id='partial-buy'; RAISE EXCEPTION 'locked order fee mutation accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
SELECT paper_sim.record_fill('profit-buy','q100','profit-buy-fill',100000);
SELECT paper_sim.record_fill('profit-sell','q110','profit-sell-fill',100000);
SELECT paper_sim.record_fill('loss-buy','q100','loss-buy-fill',100000);
SELECT paper_sim.record_fill('loss-sell','q90','loss-sell-fill',100000);
SELECT paper_sim.record_fill('partial-buy','q100','partial-fill',40000);
DO $$ DECLARE x bigint; BEGIN
 FOR i IN 1..10 LOOP SELECT paper_sim.record_fill('partial-buy','q100','partial-fill',40000) INTO x; END LOOP;
 IF (SELECT count(*) FROM paper_sim.fills WHERE external_id='partial-fill')<>1 THEN RAISE EXCEPTION 'duplicate fill'; END IF;
 IF (SELECT fee_units FROM paper_sim.fills WHERE external_id='partial-fill')<>8000 THEN RAISE EXCEPTION 'incorrect fee'; END IF;
 IF (SELECT delta_units FROM paper_sim.journal WHERE fill_id=(SELECT id FROM paper_sim.fills WHERE external_id='partial-fill') AND asset='USDT' AND book='fee_revenue')<>8000 THEN RAISE EXCEPTION 'fee journal mismatch'; END IF;
 IF (SELECT gross_units FROM paper_sim.fills WHERE external_id='partial-fill')<>40000000 OR (SELECT delta_units FROM paper_sim.journal WHERE fill_id=(SELECT id FROM paper_sim.fills WHERE external_id='partial-fill') AND asset='USDT' AND book='customer')<>-40008000 THEN RAISE EXCEPTION 'undercharged fill'; END IF;
 IF (SELECT usdt_units FROM paper_ledger.accounts WHERE id='profit')<>1009958000 THEN RAISE EXCEPTION 'profit mismatch'; END IF;
 IF (SELECT usdt_units FROM paper_ledger.accounts WHERE id='loss')<>989962000 THEN RAISE EXCEPTION 'loss mismatch'; END IF;
 IF (SELECT usdt_units FROM paper_ledger.accounts WHERE id='partial')<>959992000 THEN RAISE EXCEPTION 'partial mismatch'; END IF;
 IF EXISTS (SELECT 1 FROM paper_sim.journal GROUP BY fill_id,asset HAVING sum(delta_units)<>0) THEN RAISE EXCEPTION 'unbalanced'; END IF;
 BEGIN PERFORM paper_sim.record_fill('partial-buy','q100','partial-fill',40001); RAISE EXCEPTION 'conflict accepted'; EXCEPTION WHEN unique_violation THEN NULL; END;
 IF (SELECT count(*) FROM paper_sim.fills WHERE external_id='partial-fill')<>1 THEN RAISE EXCEPTION 'conflict changed state'; END IF;
 BEGIN PERFORM paper_sim.record_fill('partial-buy','q100','excess',60001); RAISE EXCEPTION 'overfill accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
 IF EXISTS (SELECT FROM paper_sim.fills WHERE external_id='excess') THEN RAISE EXCEPTION 'overfill persisted'; END IF;
END $$;
SELECT paper_sim.create_order('insufficient','carol','partial','q100','buy',10000000);
DO $$ DECLARE before_cash bigint; before_count bigint; BEGIN
 SELECT usdt_units INTO before_cash FROM paper_ledger.accounts WHERE id='partial';
 SELECT count(*) INTO before_count FROM paper_sim.fills;
 BEGIN PERFORM paper_sim.record_fill('insufficient','q100','insufficient-fill',10000000); RAISE EXCEPTION 'insufficient funds accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
 IF (SELECT count(*) FROM paper_sim.fills)<>before_count OR (SELECT usdt_units FROM paper_ledger.accounts WHERE id='partial')<>before_cash OR (SELECT filled FROM paper_sim.orders WHERE id='insufficient')<>0 THEN RAISE EXCEPTION 'partial write after failure'; END IF;
END $$;
CREATE FUNCTION paper_sim.test_reject_journal() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.fill_id > 0 THEN RAISE EXCEPTION 'injected journal failure'; END IF; RETURN NEW; END $$;
CREATE TRIGGER test_reject_journal BEFORE INSERT ON paper_sim.journal FOR EACH ROW EXECUTE FUNCTION paper_sim.test_reject_journal();
DO $$ DECLARE before_cash bigint; before_count bigint; BEGIN
 SELECT usdt_units INTO before_cash FROM paper_ledger.accounts WHERE id='partial'; SELECT count(*) INTO before_count FROM paper_ledger.fills;
 BEGIN PERFORM paper_sim.record_fill('partial-buy','q100','rollback-fill',10000); RAISE EXCEPTION 'expected journal failure'; EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'injected journal failure' THEN RAISE; END IF; END;
 IF (SELECT usdt_units FROM paper_ledger.accounts WHERE id='partial')<>before_cash OR (SELECT count(*) FROM paper_ledger.fills)<>before_count OR EXISTS(SELECT FROM paper_sim.fills WHERE external_id='rollback-fill') OR (SELECT filled FROM paper_sim.orders WHERE id='partial-buy')<>40000 THEN RAISE EXCEPTION 'partial write after journal failure'; END IF;
END $$;
SELECT 'PASS paper fee replay' AS result;
