\set ON_ERROR_STOP on
-- RED for gate 1: restricted app role on the normal record_fill path must fail
-- while only schema USAGE + EXECUTE on paper_sim.record_fill(text,text,text,bigint) is granted.
-- Expected exit: 3 with "permission denied for table orders".
CREATE ROLE paper_http_test NOLOGIN;
SELECT paper_ledger.create_account('fixture-owner','fixture-account',1000000000,0);
SELECT paper_sim.register_quote('fixture-quote',100000000000,'fixture:red','2026-12-29T16:00:00Z');
SELECT paper_sim.create_order('fixture-order','fixture-owner','fixture-account','fixture-quote','buy',100000);
GRANT USAGE ON SCHEMA paper_sim TO paper_http_test;
GRANT EXECUTE ON FUNCTION paper_sim.record_fill(text,text,text,bigint) TO paper_http_test;
SET ROLE paper_http_test;
SELECT paper_sim.record_fill('fixture-order','fixture-quote','fixture-red',40000);
