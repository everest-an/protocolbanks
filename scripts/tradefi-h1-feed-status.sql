-- H1 行情喂价进程状态表：喂价中断必须如实标记（不得用假价填坑）。
-- 单例行 upsert；只由可信喂价进程写；HTTP 客户端零访问。
BEGIN;
CREATE TABLE IF NOT EXISTS paper_sim.feed_status (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  state text NOT NULL CHECK (state IN ('live','degraded','stopped')),
  source text NOT NULL DEFAULT 'hl_mainnet',
  coins text[] NOT NULL DEFAULT '{}',
  last_ok_at timestamptz,
  last_error text,
  consecutive_failures integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE paper_sim.feed_status IS '行情喂价进程状态：live/degraded/stopped；degraded 期间零新报价，价格缺口如实留白';
-- ACL statement omitted: Prisma Postgres restricted superuser cannot GRANT/REVOKE; runtime is schema owner.
COMMIT;
