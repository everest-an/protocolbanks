\set ON_ERROR_STOP on
CREATE ROLE paper_http_test NOLOGIN;
SELECT paper_ledger.create_account('fixture-owner','fixture-account',1000000000,0);
SELECT paper_sim.register_quote('fixture-quote',100000000000,'fixture:permission','2026-12-29T00:00:00Z');
SELECT paper_sim.create_order('fixture-order','fixture-owner','fixture-account','fixture-quote','buy',100000);
GRANT USAGE ON SCHEMA paper_sim TO paper_http_test;
GRANT EXECUTE ON FUNCTION paper_sim.record_fill(text,text,text,bigint) TO paper_http_test;
SET ROLE paper_http_test;
DO $$ BEGIN
 BEGIN PERFORM paper_ledger.record_fill('fixture-owner','fixture-account','sim','fixture-account','bypass','buy',40000,40000000); RAISE EXCEPTION 'legacy direct entry accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN UPDATE paper_sim.quotes SET price_units=1 WHERE id='fixture-quote'; RAISE EXCEPTION 'quote update accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN UPDATE paper_sim.orders SET fee_bps=0 WHERE id='fixture-order'; RAISE EXCEPTION 'order fee update accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT paper_sim.record_fill('fixture-order','fixture-quote','fixture-fill',40000);
