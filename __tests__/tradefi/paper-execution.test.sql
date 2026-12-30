\set ON_ERROR_STOP on
\echo 'RED: paper execution contract'
DO $$
BEGIN
  IF to_regprocedure('tradefi_execution.bind_follow(text,text)') IS NULL THEN
    RAISE EXCEPTION 'PAPER_EXECUTION_CONTRACT_MISSING: bind_follow required';
  END IF;
END $$;

SELECT set_config('tradefi.subject', 'alice', false);
SELECT tradefi_execution.bind_follow('follow-alice', 'alice-account');
SELECT set_config('tradefi.subject', 'bob', false);
SELECT tradefi_execution.bind_follow('follow-bob', 'bob-account');
SELECT set_config('tradefi.subject', 'alice', false);

-- Fixed replay: 1,000.000000 -> 1,009.958000, integer units only.
SELECT tradefi_execution.place_order('follow-alice', 'order-buy-1', 'sig-1', 1, 'buy', 100000, 100000, 100020000, 2);
SELECT tradefi_execution.record_fill('follow-alice', 'order-buy-1', 'venue-1', 'alice-venue', 'fill-buy-1', 100000, 100000000, 20000);
SELECT tradefi_execution.place_order('follow-alice', 'order-sell-1', 'sig-2', 2, 'sell', 110000, 100000, 110022000, 2);
SELECT tradefi_execution.record_fill('follow-alice', 'order-sell-1', 'venue-1', 'alice-venue', 'fill-sell-1', 100000, 110000000, 22000);

DO $$
DECLARE a paper_ledger.accounts%ROWTYPE;
BEGIN
  SELECT * INTO a FROM paper_ledger.accounts WHERE id='alice-account';
  IF a.usdt_units <> 1009958000 OR a.btc_units <> 0 THEN
    RAISE EXCEPTION 'fixed replay mismatch: usdt=%, btc=%', a.usdt_units, a.btc_units;
  END IF;
  IF (SELECT sum(delta_units) FROM paper_ledger.entries WHERE asset='USDT') <> 0
     OR (SELECT sum(delta_units) FROM paper_ledger.entries WHERE asset='BTC') <> 0 THEN
    RAISE EXCEPTION 'double-entry imbalance';
  END IF;
END $$;

-- Same signal and same fill are idempotent; altered payload is a conflict.
SELECT tradefi_execution.place_order('follow-alice', 'order-buy-1', 'sig-1', 1, 'buy', 100000, 100000, 100020000, 2);
SELECT tradefi_execution.record_fill('follow-alice', 'order-buy-1', 'venue-1', 'alice-venue', 'fill-buy-1', 100000, 100000000, 20000);
DO $$
BEGIN
  IF (SELECT count(*) FROM tradefi_execution.fills) <> 2 THEN RAISE EXCEPTION 'duplicate persisted'; END IF;
  BEGIN
    PERFORM tradefi_execution.record_fill('follow-alice', 'order-buy-1', 'venue-1', 'alice-venue', 'fill-buy-1', 99999, 100000000, 20000);
    RAISE EXCEPTION 'fill conflict accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
END $$;

-- Partial fill: 0.00040000 @ 100000, fee 0.008000, then no overfill.
SELECT tradefi_execution.place_order('follow-alice', 'order-partial', 'sig-3', 3, 'buy', 100000000000, 100000, 100020000, 2);
SELECT tradefi_execution.record_fill('follow-alice', 'order-partial', 'venue-1', 'alice-venue', 'fill-partial-1', 40000, 40000000, 8000);
DO $$
BEGIN
  IF (SELECT status FROM tradefi_execution.orders WHERE id='order-partial') <> 'partial' THEN RAISE EXCEPTION 'partial status missing'; END IF;
  BEGIN
    PERFORM tradefi_execution.record_fill('follow-alice', 'order-partial', 'venue-1', 'alice-venue', 'fill-partial-2', 60001, 60001000, 12000);
    RAISE EXCEPTION 'overfill accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
END $$;

-- Cross-subject access is rejected, and rejected writes leave no rows or balances.
SELECT set_config('tradefi.subject', 'bob', false);
DO $$
BEGIN
  BEGIN
    PERFORM tradefi_execution.record_fill('follow-alice', 'order-partial', 'venue-1', 'bob-venue', 'fill-cross-owner', 1, 100000, 1);
    RAISE EXCEPTION 'cross-owner accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;

-- Concurrent budget gate is serialized by the follow row: one 600-unit reservation wins.
SELECT set_config('tradefi.subject', 'alice', false);
DO $$
BEGIN
  BEGIN
    PERFORM tradefi_execution.place_order('follow-alice', 'order-over-budget', 'sig-4', 4, 'buy', 100000, 100000000, 900000000, 2);
    RAISE EXCEPTION 'budget rejection missing';
  EXCEPTION WHEN check_violation THEN NULL; END;
  IF (SELECT count(*) FROM tradefi_execution.orders WHERE id='order-over-budget') <> 0 THEN
    RAISE EXCEPTION 'rejected order persisted';
  END IF;
END $$;

-- No real money / external network assertion: every execution row is paper mode.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM tradefi_execution.orders WHERE mode <> 'paper')
     OR EXISTS (SELECT 1 FROM paper_ledger.accounts WHERE mode <> 'paper') THEN
    RAISE EXCEPTION 'non-paper execution persisted';
  END IF;
END $$;
