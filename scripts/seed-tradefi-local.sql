-- 本地种子（隔离容器专用）：用户 A/B/作者 C + 365 天会话（pb_session 直连）
-- + A/B 预算各 1000.000000（1e-6 整数）+ 已发布策略（作者 C）+ 初始 tick 100000.00000000（1e-8）。
-- 会话令牌：isolated-test-session-a/b/c，库内只存 sha256。幂等：重复执行无副作用。
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

INSERT INTO auth_users (id, email, email_verified, has_wallet, onboarding_completed)
VALUES
  ('user-a-local', 'a@local.test', true,  true,  true),
  ('user-b-local', 'b@local.test', true,  true,  true),
  ('user-c-local', 'c@local.test', true,  true,  true)
ON CONFLICT DO NOTHING;

INSERT INTO embedded_wallets (id, user_id, address, chain_type, is_primary)
VALUES
  ('wallet-a-local', 'user-a-local', 'TLocalBootstrapWalletA00000000001', 'TRON', true),
  ('wallet-b-local', 'user-b-local', 'TLocalBootstrapWalletB00000000001', 'TRON', true),
  ('wallet-c-local', 'user-c-local', 'TLocalBootstrapWalletC00000000001', 'TRON', true)
ON CONFLICT DO NOTHING;

INSERT INTO auth_sessions (user_id, session_token_hash, device_fingerprint, ip_address, user_agent, expires_at, last_active_at)
SELECT u.id,
       encode(digest('isolated-test-session-' || split_part(u.email,'@',1), 'sha256'), 'hex'),
       'local-dev', '127.0.0.1', 'bootstrap-local-db',
       now() + interval '365 days', now()
FROM auth_users u
WHERE u.email IN ('a@local.test','b@local.test','c@local.test')
ON CONFLICT DO NOTHING;

INSERT INTO tradefi_b1_signal_sources (id, author_id, verified)
VALUES ('local-dev-source', 'user-c-local', true)
ON CONFLICT DO NOTHING;

-- strategy⇄revision 环形 FK：先插 draft(NULL published_revision)，再插 revision，最后回填
INSERT INTO tradefi_b1_strategies (id, author_id, signal_source_id, name, kind, version, status, published_revision_id)
VALUES ('11111111-1111-4111-8111-111111111111', 'user-c-local', 'local-dev-source',
        'Local Bootstrap BTC Leader', 'leader', 1, 'draft', NULL)
ON CONFLICT DO NOTHING;

INSERT INTO tradefi_b1_revisions (id, strategy_id, thesis, loss_scenario, created_version)
VALUES ('22222222-2222-4222-8222-222222222222',
        '11111111-1111-4111-8111-111111111111',
        'bootstrap seed strategy', 'seed only, not investment advice', 1)
ON CONFLICT DO NOTHING;

UPDATE tradefi_b1_strategies
   SET status = 'published', published_revision_id = '22222222-2222-4222-8222-222222222222'
 WHERE id = '11111111-1111-4111-8111-111111111111'
   AND published_revision_id IS NULL;

-- cash 口径=十进制 USDT 字符串（代码层 parseUnits(cash,6)，与 follows.budget 同单位）
INSERT INTO tradefi_budget.accounts (owner_id, cash)
VALUES ('user-a-local', 1000.000000), ('user-b-local', 1000.000000)
ON CONFLICT DO NOTHING;

INSERT INTO paper_sim.market_ticks (price_units) VALUES (100000000000);
COMMIT;
