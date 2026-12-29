\set ON_ERROR_STOP on
SELECT paper_ledger.create_account('race-owner','race-account',1000000000,0);
SELECT paper_sim.register_quote('race-quote',100000000000,'fixture:race','2026-12-29T00:00:00Z');
SELECT paper_sim.create_order('race-order','race-owner','race-account','race-quote','buy',100000);
