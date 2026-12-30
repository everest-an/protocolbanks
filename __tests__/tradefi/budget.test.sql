\set ON_ERROR_STOP on
-- Run only in a newly created, isolated database. No migration is loaded here.
DO $$ BEGIN
  IF to_regprocedure('tradefi_budget.reserve(text,text,text,text,numeric)') IS NULL THEN
    RAISE EXCEPTION 'BUDGET_CONTRACT_MISSING: atomic reservation function required';
  END IF;
END $$;

BEGIN;
INSERT INTO tradefi_budget.accounts(owner_id,cash) VALUES ('budget-alice',1000),('budget-bob',500);
SELECT set_config('tradefi.subject','budget-alice',false);
SELECT tradefi_budget.reserve('a-one','s-one','r-one','First snapshot',400);
SELECT tradefi_budget.reserve('a-two','s-two','r-two','Second snapshot',600);
DO $$ BEGIN
  IF (SELECT reserved_cash <> 1000 OR available_cash <> 0 OR cash <> 1000 FROM tradefi_budget.portfolio()) THEN
    RAISE EXCEPTION 'same user two strategies must share one cash pool';
  END IF;
  IF (SELECT count(*) FROM tradefi_budget.my_follows()) <> 2 THEN RAISE EXCEPTION 'two follows missing'; END IF;
  BEGIN
    PERFORM tradefi_budget.reserve('a-over','s-three','r-three','Over',0.000001);
    RAISE EXCEPTION 'overbudget accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    PERFORM tradefi_budget.reserve('a-one','s-one','r-one','Duplicate',1);
    RAISE EXCEPTION 'duplicate accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  IF (SELECT reserved_cash FROM tradefi_budget.portfolio()) <> 1000 THEN RAISE EXCEPTION 'failed write leaked reserve'; END IF;
END $$;
SELECT set_config('tradefi.subject','budget-bob',false);
DO $$ BEGIN
  IF (SELECT reserved_cash <> 0 OR available_cash <> 500 FROM tradefi_budget.portfolio()) THEN RAISE EXCEPTION 'user isolation failed'; END IF;
  IF EXISTS (SELECT FROM tradefi_budget.my_follows()) THEN RAISE EXCEPTION 'other user follows leaked'; END IF;
END $$;
SELECT tradefi_budget.reserve('b-one','s-one','r-one','Bob snapshot',250);
DO $$ DECLARE amount numeric; BEGIN
  FOREACH amount IN ARRAY ARRAY[0,-1,0.0000001,'NaN'::numeric,'Infinity'::numeric,NULL::numeric] LOOP
    BEGIN
      PERFORM tradefi_budget.reserve('bad','s','r','name',amount);
      RAISE EXCEPTION 'invalid budget accepted: %',amount;
    EXCEPTION WHEN check_violation THEN NULL; END;
  END LOOP;
  BEGIN
    INSERT INTO tradefi_budget.accounts VALUES ('budget-bob',9999);
    RAISE EXCEPTION 'account refresh accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
END $$;
SELECT set_config('tradefi.subject','budget-alice',false);
-- Existing non-owner PostgreSQL role; no global roles are created or altered.
SET LOCAL ROLE pg_read_all_data;
DO $$ BEGIN
  IF (SELECT count(*) FROM tradefi_budget.accounts) <> 1 OR
     (SELECT count(*) FROM tradefi_budget.follows) <> 2 THEN RAISE EXCEPTION 'RLS isolation failed'; END IF;
  BEGIN
    UPDATE tradefi_budget.accounts SET cash=9999;
    RAISE EXCEPTION 'untrusted table write accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT set_config('tradefi.subject','',false);
DO $$ BEGIN
  BEGIN
    PERFORM tradefi_budget.reserve('anonymous','s','r','name',1);
    RAISE EXCEPTION 'anonymous reservation accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
\echo PASS unit: two strategies, two users, exact precision, rejection rollback, one-time identity, RLS

-- Real independent backend sessions, both connected exclusively to current_database().
CREATE EXTENSION IF NOT EXISTS dblink;
INSERT INTO tradefi_budget.accounts(owner_id,cash) VALUES ('budget-race',1000);
CREATE FUNCTION public.budget_test_attempt() RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('tradefi.subject','budget-race',true);
  PERFORM tradefi_budget.reserve('race-second','s-two','r-two','Second',600);
  RETURN 'accepted';
EXCEPTION WHEN check_violation THEN RETURN 'budget_rejected';
END $$;
SELECT dblink_connect('budget_first',format('dbname=%L user=postgres',current_database()));
SELECT dblink_connect('budget_second',format('dbname=%L user=postgres',current_database()));
SELECT dblink_exec('budget_first','BEGIN');
SELECT * FROM dblink('budget_first',$q$
  SELECT set_config('tradefi.subject','budget-race',false)
$q$) AS t(subject text);
SELECT * FROM dblink('budget_first',$q$
  SELECT tradefi_budget.reserve('race-first','s-one','r-one','First',700)
$q$) AS t(follow_id text);
SELECT dblink_send_query('budget_second','SELECT public.budget_test_attempt()');
DO $$ DECLARE blocked boolean := false; BEGIN
  FOR i IN 1..100 LOOP
    SELECT EXISTS (
      SELECT FROM pg_stat_activity
      WHERE datname=current_database() AND pid<>pg_backend_pid()
        AND query='SELECT public.budget_test_attempt()' AND wait_event_type='Lock'
    ) INTO blocked;
    EXIT WHEN blocked;
    PERFORM pg_sleep(0.02);
  END LOOP;
  IF NOT blocked OR dblink_is_busy('budget_second') <> 1 THEN
    RAISE EXCEPTION 'second reservation did not actually overlap and block';
  END IF;
END $$;
SELECT dblink_exec('budget_first','COMMIT');
DO $$ DECLARE result text; BEGIN
  SELECT outcome INTO result FROM dblink_get_result('budget_second') AS t(outcome text);
  IF result IS DISTINCT FROM 'budget_rejected' THEN RAISE EXCEPTION 'race loser: %',result; END IF;
  IF (SELECT sum(budget) FROM tradefi_budget.follows WHERE owner_id='budget-race') <> 700 OR
     (SELECT cash FROM tradefi_budget.accounts WHERE owner_id='budget-race') <> 1000 THEN
    RAISE EXCEPTION 'concurrent reservations exceeded cash or changed cash';
  END IF;
END $$;
SELECT dblink_disconnect('budget_first'),dblink_disconnect('budget_second');
SELECT set_config('tradefi.subject','budget-race',false);
SELECT * FROM tradefi_budget.portfolio();
\echo PASS concurrency: observed Lock wait; 700 accepted, 600 rejected; cash=1000 reserved=700 available=300
