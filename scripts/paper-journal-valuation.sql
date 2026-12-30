-- journal 估值扩展：伴随表 paper_sim.journal_valuation + record_fill 自动估值。
-- 不改 paper_sim.journal 任何已有列；账本金额语义零改动，仅在成交入账时追加估值行。
-- 历史估值不可改（触发器禁 UPDATE/DELETE）；汇率错只能追加冲正行，不许回写。
BEGIN;
CREATE TABLE paper_sim.journal_valuation (
  fill_id bigint NOT NULL REFERENCES paper_sim.fills(id),
  asset text NOT NULL CHECK (asset IN ('BTC','USDT')),
  usd_units bigint NOT NULL CHECK (usd_units >= 0),
  usd_rate numeric NOT NULL CHECK (usd_rate > 0),
  usd_rate_source text NOT NULL CHECK (usd_rate_source <> ''),
  valued_at timestamptz NOT NULL,
  PRIMARY KEY (fill_id, asset),
  FOREIGN KEY (fill_id) REFERENCES paper_sim.fills(id)
);
-- 说明：未用复合 FK (fill_id,asset)→journal，因 journal 每个 fill 的 BTC 腿含
-- customer+clearing 两行，(fill_id,asset) 按设计不唯一；估值以 fills.id 为锚、
-- 按 (fill_id,asset) 成对唯一，与 journal 分录集一一对应。
COMMENT ON TABLE paper_sim.journal_valuation IS 'journal 分录美元估值伴随表：每笔成交每资产一行；历史不可改，汇率错只能冲正';
COMMENT ON COLUMN paper_sim.journal_valuation.usd_units IS '该资产腿的美元估值，整数最小单位（USD 1e-6）；BTC 腿=成交 gross，USDT 腿=净额';
COMMENT ON COLUMN paper_sim.journal_valuation.usd_rate IS '估值时点汇率；BTC=成交价/1e6（USDT 每 BTC），USDT=1';
COMMENT ON COLUMN paper_sim.journal_valuation.usd_rate_source IS '汇率来源：测试期 sim_quote/stablecoin；生产期 Chainlink 或交易所中间价，只改 source 不改表';
COMMENT ON COLUMN paper_sim.journal_valuation.valued_at IS '估值取价时间';
-- 与 quotes/fee_versions 同款不可变触发器：历史估值禁改禁删
CREATE TRIGGER valuation_immutable BEFORE UPDATE OR DELETE ON paper_sim.journal_valuation
  FOR EACH ROW EXECUTE FUNCTION paper_sim.immutable_record();

-- record_fill：在既有分录写入后追加两行估值；成交回放（同 external_id 幂等返回）不重复估值。
CREATE OR REPLACE FUNCTION paper_sim.record_fill(p_order text,p_quote text,p_external text,p_quantity bigint) RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE o paper_sim.orders%ROWTYPE; q paper_sim.quotes%ROWTYPE; f paper_sim.fills%ROWTYPE; gross numeric; fee numeric; net bigint; ledger_id bigint; new_id bigint;
BEGIN
 IF p_order IS NULL OR p_quote IS NULL OR p_external IS NULL OR p_external='' OR p_quantity IS NULL OR p_quantity<=0 THEN RAISE EXCEPTION 'invalid fill' USING ERRCODE='23514'; END IF;
 SELECT * INTO o FROM paper_sim.orders WHERE id=p_order FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'order unavailable' USING ERRCODE='42501'; END IF;
 SELECT * INTO f FROM paper_sim.fills WHERE external_id=p_external;
 IF FOUND THEN
   IF f.order_id<>p_order OR f.quote_id<>p_quote OR f.quantity<>p_quantity THEN RAISE EXCEPTION 'fill conflict' USING ERRCODE='23505'; END IF;
   RETURN f.id;
 END IF;
 IF o.quote_id<>p_quote OR o.filled+p_quantity>o.quantity THEN RAISE EXCEPTION 'invalid order fill' USING ERRCODE='23514'; END IF;
 SELECT * INTO STRICT q FROM paper_sim.quotes WHERE id=p_quote;
 gross := floor(q.price_units::numeric*p_quantity/100000000);
 fee := floor(gross*o.fee_bps/10000);
 IF gross<=0 OR gross>9223372036854775807 OR fee>9223372036854775807 OR (o.side='sell' AND fee>=gross) THEN RAISE EXCEPTION 'invalid amount' USING ERRCODE='23514'; END IF;
 net := CASE WHEN o.side='buy' THEN gross+fee ELSE gross-fee END;
 ledger_id := paper_ledger.record_fill(o.owner_id,o.account_id,'paper-sim',o.account_id,p_external,o.side,p_quantity,net);
 INSERT INTO paper_sim.fills(order_id,external_id,quote_id,quantity,price_units,gross_units,fee_units,ledger_fill_id) VALUES(p_order,p_external,p_quote,p_quantity,q.price_units,gross,fee,ledger_id) RETURNING id INTO new_id;
 INSERT INTO paper_sim.journal(fill_id,asset,book,delta_units) VALUES
  (new_id,'BTC','customer',CASE WHEN o.side='buy' THEN p_quantity ELSE -p_quantity END),
  (new_id,'BTC','clearing',CASE WHEN o.side='buy' THEN -p_quantity ELSE p_quantity END),
  (new_id,'USDT','customer',CASE WHEN o.side='buy' THEN -net ELSE net END),
  (new_id,'USDT','clearing',CASE WHEN o.side='buy' THEN gross ELSE -gross END),
  (new_id,'USDT','fee_revenue',fee);
 -- 美元估值：BTC 腿按成交快照价（rate=price/1e6，来源 sim_quote），USDT 腿 rate=1（来源 stablecoin）
 INSERT INTO paper_sim.journal_valuation(fill_id,asset,usd_units,usd_rate,usd_rate_source,valued_at) VALUES
  (new_id,'BTC',gross,q.price_units::numeric/1000000,'sim_quote',clock_timestamp()),
  (new_id,'USDT',net,1,'stablecoin',clock_timestamp());
 UPDATE paper_sim.orders SET filled=filled+p_quantity WHERE id=p_order;
 RETURN new_id;
END $$;
-- ACL statement omitted: Prisma Postgres restricted superuser cannot GRANT/REVOKE; runtime is schema owner.
COMMIT;
