-- Bug-A 释放路径：follow 到达终态 stopped 后，其预算预留从 reserved/available 层退出。
-- 实现=标记法：released_budget=budget（原 budget 列保持不变，历史与 CHECK(budget>0) 不动）；
-- reserved 求和一律排除已释放行（released_budget=0 过滤——旧行默认 0，改前改后数学行为逐位一致）。
-- netPnl 基准仍用原 budget（TS 侧），释放只影响预算层 reservedCash/availableCash。
BEGIN;
ALTER TABLE tradefi_budget.follows ADD COLUMN IF NOT EXISTS released_budget numeric NOT NULL DEFAULT 0 CHECK (released_budget >= 0);
COMMENT ON COLUMN tradefi_budget.follows.released_budget IS '释放标记：=budget 表示该 follow 的预留已退出预算层（stop keep/close 终态）；0=未释放';

CREATE OR REPLACE FUNCTION tradefi_budget.release(p_id text)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, tradefi_budget AS $$
DECLARE
  subject text := nullif(current_setting('tradefi.subject',true),'');
  rel tradefi_budget.follows%ROWTYPE;
BEGIN
  IF subject IS NULL THEN
    RAISE EXCEPTION 'authenticated subject required' USING ERRCODE='42501';
  END IF;
  SELECT * INTO rel FROM tradefi_budget.follows
    WHERE id=p_id AND owner_id=subject FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'follow unavailable' USING ERRCODE='42501';
  END IF;
  IF rel.status <> 'stopped' THEN
    RAISE EXCEPTION 'release requires stopped follow' USING ERRCODE='23514';
  END IF;
  IF rel.released_budget <> 0 THEN
    RETURN 0;  -- 幂等：重复释放无副作用
  END IF;
  UPDATE tradefi_budget.follows SET released_budget = budget WHERE id = p_id;
  RETURN rel.budget;
END $$;
-- ACL statement omitted: Prisma Postgres restricted superuser cannot GRANT/REVOKE; runtime is schema owner.

-- portfolio()：reserved/available 排除已释放行（其余逐字保留）
CREATE OR REPLACE FUNCTION tradefi_budget.portfolio()
RETURNS TABLE(currency text,cash numeric,reserved_cash numeric,available_cash numeric)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, tradefi_budget AS $$
  SELECT 'USDT'::text,a.cash,coalesce(sum(f.budget) FILTER (WHERE f.released_budget=0),0),
    a.cash-coalesce(sum(f.budget) FILTER (WHERE f.released_budget=0),0)
  FROM tradefi_budget.accounts a
  LEFT JOIN tradefi_budget.follows f ON f.owner_id=a.owner_id
  WHERE a.owner_id=nullif(current_setting('tradefi.subject',true),'')
  GROUP BY a.owner_id,a.cash
$$;

-- reserve()：可用额度求合同样排除已释放行（其余逐字保留）
CREATE OR REPLACE FUNCTION tradefi_budget.reserve(
  p_id text, p_strategy text, p_revision text, p_name text, p_budget numeric
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, tradefi_budget AS $$
DECLARE
  subject text := nullif(current_setting('tradefi.subject',true),'');
  account_cash numeric;
  reserved numeric;
BEGIN
  IF subject IS NULL THEN
    RAISE EXCEPTION 'authenticated subject required' USING ERRCODE='42501';
  END IF;
  IF p_budget IS NULL OR NOT (p_budget > 0 AND p_budget < 100000000000000)
     OR scale(p_budget) > 6 THEN
    RAISE EXCEPTION 'invalid USDT budget' USING ERRCODE='23514';
  END IF;
  UPDATE tradefi_budget.accounts SET cash=cash
    WHERE owner_id=subject RETURNING cash INTO account_cash;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'paper account unavailable' USING ERRCODE='42501';
  END IF;
  IF EXISTS (SELECT FROM tradefi_budget.follows WHERE owner_id=subject AND id=p_id) THEN
    RAISE EXCEPTION 'follow identity conflict' USING ERRCODE='23505';
  END IF;
  SELECT coalesce(sum(budget),0) INTO reserved
    FROM tradefi_budget.follows WHERE owner_id=subject AND released_budget=0;
  IF p_budget > account_cash-reserved THEN
    RAISE EXCEPTION 'paper budget exceeded' USING ERRCODE='23514';
  END IF;
  INSERT INTO tradefi_budget.follows(id,owner_id,strategy_id,revision_id,strategy_name,budget)
    VALUES(p_id,subject,p_strategy,p_revision,p_name,p_budget);
  RETURN p_id;
END $$;
COMMIT;
