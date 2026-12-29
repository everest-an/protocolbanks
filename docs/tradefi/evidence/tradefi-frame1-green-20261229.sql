\set ON_ERROR_STOP on
-- Gate 1 + Gate 2 acceptance: restricted app role drives the minimal business path
-- (subject -> order -> fill) through the controlled paper_sim.http_* entries only.
-- Required cases: missing-fee request rejected, duplicate callback idempotent (10 callbacks,
-- one booking), two-user fund isolation. All amounts integer units (USDT 1e-6, BTC 1e-8).
-- Fixed acceptance number re-checked here: partial 0.00040000 BTC @ 100000 -> fee 8000,
-- balance 1000000000 - 40008000 = 959992000.

-- Section 1: fixtures (admin only)
CREATE ROLE tradefi_http NOLOGIN;
SELECT paper_ledger.create_account('user-a','acct-a',1000000000,0);
SELECT paper_ledger.create_account('user-b','acct-b',1000000000,0);
SELECT paper_sim.register_quote('q-frame1',100000000000,'fixture:frame1','2026-12-29T16:00:00Z');
GRANT USAGE ON SCHEMA paper_sim TO tradefi_http;
GRANT EXECUTE ON FUNCTION paper_sim.http_create_order(text,text,text,text,bigint) TO tradefi_http;
GRANT EXECUTE ON FUNCTION paper_sim.http_record_fill(text,text,text,bigint) TO tradefi_http;

-- Section 2: positive path, user A through the restricted role
SET ROLE tradefi_http;
SET tradefi.subject = 'user-a';
SELECT paper_sim.http_create_order('ord-a1','acct-a','q-frame1','buy',100000);
SELECT paper_sim.http_record_fill('ord-a1','q-frame1','ext-a1',40000);

-- Section 3: duplicate callback idempotency (9 repeats on top of the first = 10 total)
DO $do$ DECLARE base bigint; cur bigint; i int; BEGIN
  SELECT paper_sim.http_record_fill('ord-a1','q-frame1','ext-a1',40000) INTO base;
  FOR i IN 1..9 LOOP
    SELECT paper_sim.http_record_fill('ord-a1','q-frame1','ext-a1',40000) INTO cur;
    IF cur IS NULL OR cur <> base THEN
      RAISE EXCEPTION 'idempotency broken at repeat %', i USING ERRCODE = '23514';
    END IF;
  END LOOP;
END $do$;

-- Section 4: negatives as restricted role (subject still user-a)
DO $do$ BEGIN
  -- missing-fee shape 1: legacy caller-net entry must stay closed for the restricted role
  BEGIN
    PERFORM paper_ledger.record_fill('user-a','acct-a','paper-sim','acct-a','ext-bypass','buy',40000,40000000);
    RAISE EXCEPTION 'legacy net entry accepted for restricted role' USING ERRCODE = '23514';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  -- missing-fee shape 2: internal invoker entry must stay closed (fee is server-recomputed only)
  BEGIN
    PERFORM paper_sim.record_fill('ord-a1','q-frame1','ext-direct',40000);
    RAISE EXCEPTION 'internal record_fill accepted for restricted role' USING ERRCODE = '23514';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  -- two-user isolation: another user's order is not fillable
  BEGIN
    PERFORM paper_sim.http_record_fill('ord-b1','q-frame1','ext-cross',40000);
    RAISE EXCEPTION 'cross-user fill accepted' USING ERRCODE = '23514';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  -- table privileges stay denied (ledger privacy)
  BEGIN
    PERFORM 1 FROM paper_sim.orders LIMIT 1;
    RAISE EXCEPTION 'table read accepted for restricted role' USING ERRCODE = '23514';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  -- quote tamper stays denied
  BEGIN
    UPDATE paper_sim.quotes SET price_units = 1 WHERE id = 'q-frame1';
    RAISE EXCEPTION 'quote update accepted for restricted role' USING ERRCODE = '23514';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $do$;

-- Section 5: two-user isolation, positive side for user B
SET tradefi.subject = 'user-b';
DO $do$ BEGIN
  -- B cannot bind A's account into B's order
  BEGIN
    PERFORM paper_sim.http_create_order('ord-bx','acct-a','q-frame1','buy',100000);
    RAISE EXCEPTION 'cross-account order accepted' USING ERRCODE = '23514';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $do$;
SELECT paper_sim.http_create_order('ord-b1','acct-b','q-frame1','buy',100000);
SELECT paper_sim.http_record_fill('ord-b1','q-frame1','ext-b1',40000);
RESET ROLE;

-- Section 6: admin assertions
DO $do$
DECLARE a_usdt bigint; a_btc bigint; b_usdt bigint; b_btc bigint;
        n_sim int; n_ledger int; gross bigint; fee bigint; filled_a bigint; filled_b bigint;
        r record;
BEGIN
  SELECT usdt_units, btc_units INTO a_usdt, a_btc FROM paper_ledger.accounts WHERE id = 'acct-a';
  SELECT usdt_units, btc_units INTO b_usdt, b_btc FROM paper_ledger.accounts WHERE id = 'acct-b';
  IF a_usdt <> 959992000 OR a_btc <> 40000 THEN
    RAISE EXCEPTION 'A balance wrong: % / %', a_usdt, a_btc USING ERRCODE = '23514'; END IF;
  IF b_usdt <> 959992000 OR b_btc <> 40000 THEN
    RAISE EXCEPTION 'B balance wrong: % / %', b_usdt, b_btc USING ERRCODE = '23514'; END IF;
  SELECT count(*) INTO n_sim FROM paper_sim.fills;
  IF n_sim <> 2 THEN
    RAISE EXCEPTION 'sim fill count % (idempotency or bypass leak)', n_sim USING ERRCODE = '23514'; END IF;
  SELECT count(*) INTO n_ledger FROM paper_ledger.fills;
  IF n_ledger <> 2 THEN
    RAISE EXCEPTION 'ledger fill count %', n_ledger USING ERRCODE = '23514'; END IF;
  SELECT gross_units, fee_units INTO gross, fee FROM paper_sim.fills WHERE external_id = 'ext-a1';
  IF gross <> 40000000 OR fee <> 8000 THEN
    RAISE EXCEPTION 'server fee recompute wrong: gross=% fee=%', gross, fee USING ERRCODE = '23514'; END IF;
  SELECT filled INTO filled_a FROM paper_sim.orders WHERE id = 'ord-a1';
  SELECT filled INTO filled_b FROM paper_sim.orders WHERE id = 'ord-b1';
  IF filled_a <> 40000 OR filled_b <> 40000 THEN
    RAISE EXCEPTION 'order filled wrong: % / %', filled_a, filled_b USING ERRCODE = '23514'; END IF;
  FOR r IN
    SELECT f.id AS fill_id, j.asset, sum(j.delta_units) AS d, 'sim'::text AS src
      FROM paper_sim.journal j JOIN paper_sim.fills f ON f.id = j.fill_id GROUP BY f.id, j.asset
    UNION ALL
    SELECT pf.id, e.asset, sum(e.delta_units), 'ledger' FROM paper_ledger.entries e
      JOIN paper_ledger.fills pf ON pf.id = e.fill_id GROUP BY pf.id, e.asset
  LOOP
    IF r.d <> 0 THEN
      RAISE EXCEPTION 'unbalanced % fill % asset % sum %', r.src, r.fill_id, r.asset, r.d USING ERRCODE = '23514'; END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM paper_sim.fills WHERE external_id IN ('ext-bypass','ext-direct','ext-cross')) THEN
    RAISE EXCEPTION 'bypass fill present' USING ERRCODE = '23514'; END IF;
  RAISE NOTICE 'FRAME1 GREEN OK: A=%/% B=%/% sim_fills=% ledger_fills=% gross=% fee=%',
    a_usdt, a_btc, b_usdt, b_btc, n_sim, n_ledger, gross, fee;
END $do$;
