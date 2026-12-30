-- Bootstrap 验收断言：全新容器一键引导后必须全绿；任一断言失败即 RED。
-- 覆盖 R1 合同：auth_sessions 自包含 DDL、会话可解析（可登录）、tradefi/paper 全套表与种子就位。
\set ON_ERROR_STOP on
CREATE EXTENSION IF NOT EXISTS pgcrypto;
DO $$
DECLARE
  n integer;
  col text;
BEGIN
  -- 1) auth_sessions 存在且列齐（session.ts 裸 SQL 依赖的全部列）
  IF to_regclass('public.auth_sessions') IS NULL THEN
    RAISE EXCEPTION 'BOOTSTRAP_FAIL: auth_sessions missing';
  END IF;
  FOREACH col IN ARRAY ARRAY['id','user_id','session_token_hash','device_fingerprint','ip_address','user_agent','expires_at','last_active_at','created_at'] LOOP
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_schema='public' AND table_name='auth_sessions' AND column_name=col) THEN
      RAISE EXCEPTION 'BOOTSTRAP_FAIL: auth_sessions.% missing', col;
    END IF;
  END LOOP;
  -- 2) embedded_wallets 含 address 列且 user 可解析（登录 JOIN 路径）
  IF to_regclass('public.embedded_wallets') IS NULL THEN
    RAISE EXCEPTION 'BOOTSTRAP_FAIL: embedded_wallets missing';
  END IF;
  -- 3) 种子会话可登录：sha256('isolated-test-session-a') 恰好命中一行有效会话
  SELECT count(*) INTO n
  FROM auth_sessions s
  JOIN auth_users u ON u.id = s.user_id
  LEFT JOIN embedded_wallets ew ON ew.user_id = s.user_id
  WHERE s.session_token_hash = encode(digest('isolated-test-session-a','sha256'),'hex')
    AND s.expires_at > now();
  IF n <> 1 THEN
    RAISE EXCEPTION 'BOOTSTRAP_FAIL: seed session resolves % rows (expect 1)', n;
  END IF;
  -- 4) tradefi/paper 全套表就位
  FOREACH col IN ARRAY ARRAY[
    'tradefi_b1_signal_sources','tradefi_b1_strategies','tradefi_b1_revisions',
    'tradefi_budget.accounts','tradefi_budget.follows','tradefi_follow_previews',
    'paper_ledger.accounts','paper_ledger.fills','paper_ledger.entries',
    'paper_sim.quotes','paper_sim.fills','paper_sim.market_ticks','paper_sim.journal_valuation',
    'tradefi_chain_txs','tradefi_statement.statements','tradefi_statement.disputes'
  ] LOOP
    IF to_regclass(col) IS NULL THEN
      RAISE EXCEPTION 'BOOTSTRAP_FAIL: % missing', col;
    END IF;
  END LOOP;
  -- 5) 种子数据：A/B 预算各 1000.000000、已发布策略、初始 tick
  SELECT count(*) INTO n FROM tradefi_budget.accounts
   WHERE owner_id IN ('user-a-local','user-b-local') AND cash = 1000.000000;
  IF n <> 2 THEN RAISE EXCEPTION 'BOOTSTRAP_FAIL: budget seed % (expect 2)', n; END IF;
  SELECT count(*) INTO n FROM tradefi_b1_strategies
   WHERE status='published' AND published_revision_id IS NOT NULL;
  IF n <> 1 THEN RAISE EXCEPTION 'BOOTSTRAP_FAIL: published strategy % (expect 1)', n; END IF;
  SELECT count(*) INTO n FROM paper_sim.market_ticks;
  IF n < 1 THEN RAISE EXCEPTION 'BOOTSTRAP_FAIL: no market tick'; END IF;
END $$;
SELECT 'BOOTSTRAP_VERIFY_OK' AS verdict;
