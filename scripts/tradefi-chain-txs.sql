-- 链上交易台账：结算上链 / 领取 / 注资三类交易的链上凭证、Gas 消耗与美元估值。
-- 只由可信服务端写入；不向 HTTP 客户端暴露写入口。金额一律整数最小单位。
BEGIN;
CREATE TABLE tradefi_chain_txs (
  network text NOT NULL CHECK (network IN ('NILE','TRON','EVM')),
  txid text NOT NULL UNIQUE,
  purpose text NOT NULL CHECK (purpose IN ('settlement_publish','claim','fund')),
  asset text NOT NULL,
  amount_units bigint NOT NULL CHECK (amount_units >= 0),
  energy_used bigint,
  bandwidth_used bigint,
  gas_used bigint,
  gas_price bigint,
  fee_payer_role text CHECK (fee_payer_role IN ('platform','recipient')),
  fee_native_units bigint,
  fee_native_asset text,
  fee_usd_units bigint,
  usd_rate numeric,
  usd_rate_source text,
  valued_at timestamptz,
  block_number bigint,
  confirmed_at timestamptz,
  status text,
  batch_id text,
  entitlement_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE tradefi_chain_txs IS '链上交易台账：每条链上交易一行，含 Gas 消耗与美元估值';
COMMENT ON COLUMN tradefi_chain_txs.network IS '链网络：NILE=TRON Nile 测试网，TRON=TRON 主网，EVM=通用 EVM 链';
COMMENT ON COLUMN tradefi_chain_txs.txid IS '链上交易哈希，全局唯一，防重复记账';
COMMENT ON COLUMN tradefi_chain_txs.purpose IS '交易目的：settlement_publish=结算上链发布，claim=用户领取，fund=平台注资';
COMMENT ON COLUMN tradefi_chain_txs.asset IS '链上资产符号（如 USDT、TRX），金额单位见 amount_units';
COMMENT ON COLUMN tradefi_chain_txs.amount_units IS '交易金额，整数最小单位（如 USDT 1e-6）';
COMMENT ON COLUMN tradefi_chain_txs.energy_used IS 'TRON Energy 消耗';
COMMENT ON COLUMN tradefi_chain_txs.bandwidth_used IS 'TRON Bandwidth 消耗';
COMMENT ON COLUMN tradefi_chain_txs.gas_used IS 'EVM Gas 用量';
COMMENT ON COLUMN tradefi_chain_txs.gas_price IS 'Gas 单价（wei / sun）';
COMMENT ON COLUMN tradefi_chain_txs.fee_payer_role IS '手续费承担方角色：platform=平台，recipient=收款方';
COMMENT ON COLUMN tradefi_chain_txs.fee_native_units IS '手续费金额（链原生币最小单位）';
COMMENT ON COLUMN tradefi_chain_txs.fee_native_asset IS '手续费币种（如 TRX、ETH）';
COMMENT ON COLUMN tradefi_chain_txs.fee_usd_units IS '手续费的美元估值，整数最小单位（USD 1e-6）';
COMMENT ON COLUMN tradefi_chain_txs.usd_rate IS '估值时点汇率（1 单位原生币兑美元，numeric）';
COMMENT ON COLUMN tradefi_chain_txs.usd_rate_source IS '汇率来源：测试期 sim_quote/固定值；生产期 Chainlink 或交易所中间价';
COMMENT ON COLUMN tradefi_chain_txs.valued_at IS '估值取价时间';
COMMENT ON COLUMN tradefi_chain_txs.block_number IS '交易所在块高';
COMMENT ON COLUMN tradefi_chain_txs.confirmed_at IS '链上确认时间';
COMMENT ON COLUMN tradefi_chain_txs.status IS '链上状态（pending/confirmed/reverted 等），由可信确认器回写';
COMMENT ON COLUMN tradefi_chain_txs.batch_id IS '关联结算批次（结算上链场景）';
COMMENT ON COLUMN tradefi_chain_txs.entitlement_id IS '关联领取权益（claim 场景）';
COMMENT ON COLUMN tradefi_chain_txs.created_at IS '台账行创建时间';
-- ACL statement omitted: Prisma Postgres restricted superuser cannot GRANT/REVOKE; runtime is schema owner.
COMMIT;
