-- 月度分账单：按月 UTC 关账聚合已入账成交费用（paper_sim.journal fee_revenue）。
-- 作者 3000 bps、有效渠道 1500 bps，各自向下取整，尾差归平台；无渠道归平台（SETTLEMENT.md）。
-- 历史关账冻结不重算；异议冻结后 payable 不变；状态机 pending→review→payable→funded→confirmed。
BEGIN;
CREATE SCHEMA tradefi_statement;
CREATE TABLE tradefi_statement.statements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period text NOT NULL CHECK (period ~ '^\d{4}-\d{2}$'),
  role text NOT NULL CHECK (role IN ('author','channel','platform')),
  subject_id text NOT NULL,
  currency text NOT NULL DEFAULT 'USDT',
  gross bigint NOT NULL CHECK (gross >= 0),
  adjustments bigint NOT NULL DEFAULT 0,
  costs bigint NOT NULL DEFAULT 0,
  eligible bigint NOT NULL CHECK (eligible >= 0),
  share_bps integer NOT NULL CHECK (share_bps BETWEEN 0 AND 10000),
  payable bigint NOT NULL CHECK (payable >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','review','payable','disputed','funded','confirmed')),
  attribution_mode text NOT NULL DEFAULT 'direct' CHECK (attribution_mode IN ('direct','with_channel')),
  batch_id text, entitlement_id text, tx_id text,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (period, role, subject_id)
);
CREATE TABLE tradefi_statement.disputes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  statement_id uuid NOT NULL REFERENCES tradefi_statement.statements(id),
  expected_version integer NOT NULL,
  reason text NOT NULL,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE tradefi_statement.statements IS '月度分账单：本人归属口径可见；测试期异议窗 SHORT_DISPUTE_SECONDS 加速';
-- ACL statement omitted: Prisma Postgres restricted superuser cannot GRANT/REVOKE; runtime is schema owner.
COMMIT;
