-- R4 冲正伴随表：估值/链上台账错误一律追加独立冲正行修正，绝不改写历史行。
-- 语义沿 paper-journal-valuation.sql「汇率错只能追加冲正行，不许回写」；
-- 有效值 = 原行值 + Σ(同锚冲正行 units_delta)。冲正行自身禁改禁删（immutable 触发器）。
BEGIN;
CREATE TABLE paper_sim.journal_valuation_reversal (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  fill_id bigint NOT NULL REFERENCES paper_sim.fills(id),
  asset text NOT NULL CHECK (asset IN ('BTC','USDT')),
  usd_units_delta bigint NOT NULL CHECK (usd_units_delta <> 0),
  reason text NOT NULL CHECK (length(btrim(reason)) > 0),
  corrected_rate numeric CHECK (corrected_rate IS NULL OR corrected_rate > 0),
  corrected_rate_source text CHECK (corrected_rate_source IS NULL OR corrected_rate_source <> ''),
  reversed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK ((corrected_rate IS NULL) = (corrected_rate_source IS NULL))
);
COMMENT ON TABLE paper_sim.journal_valuation_reversal IS '估值冲正：journal_valuation 的追加式修正行；有效估值=原行+Σdelta；原行永不改写';
COMMENT ON COLUMN paper_sim.journal_valuation_reversal.usd_units_delta IS '带符号修正量（USD 1e-6 整数）；多记为负、少记为正；0 被 CHECK 拒绝';
COMMENT ON COLUMN paper_sim.journal_valuation_reversal.corrected_rate IS '冲正后采用的正确汇率（可空；与 source 成对出现）';
CREATE TRIGGER valuation_reversal_immutable BEFORE UPDATE OR DELETE ON paper_sim.journal_valuation_reversal
  FOR EACH ROW EXECUTE FUNCTION paper_sim.immutable_record();
-- ACL statement omitted: Prisma Postgres restricted superuser cannot GRANT/REVOKE; runtime is schema owner.

CREATE TABLE tradefi_chain_txs_reversal (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  txid text NOT NULL REFERENCES tradefi_chain_txs(txid),
  field text NOT NULL CHECK (field IN ('amount_units','fee_usd_units','fee_native_units')),
  units_delta bigint NOT NULL CHECK (units_delta <> 0),
  reason text NOT NULL CHECK (length(btrim(reason)) > 0),
  corrected_usd_rate numeric CHECK (corrected_usd_rate IS NULL OR corrected_usd_rate > 0),
  corrected_usd_rate_source text CHECK (corrected_usd_rate_source IS NULL OR corrected_usd_rate_source <> ''),
  reversed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK ((corrected_usd_rate IS NULL) = (corrected_usd_rate_source IS NULL))
);
COMMENT ON TABLE tradefi_chain_txs_reversal IS '链上台账冲正：tradefi_chain_txs 的追加式修正行；有效值=原行+Σdelta；原行永不改写';
COMMENT ON COLUMN tradefi_chain_txs_reversal.field IS '被修正的记账字段：amount_units/fee_usd_units/fee_native_units';
COMMENT ON COLUMN tradefi_chain_txs_reversal.units_delta IS '带符号修正量（整数最小单位）；0 被 CHECK 拒绝';
CREATE TRIGGER chain_txs_reversal_immutable BEFORE UPDATE OR DELETE ON tradefi_chain_txs_reversal
  FOR EACH ROW EXECUTE FUNCTION paper_sim.immutable_record();
-- ACL statement omitted: Prisma Postgres restricted superuser cannot GRANT/REVOKE; runtime is schema owner.
COMMIT;
