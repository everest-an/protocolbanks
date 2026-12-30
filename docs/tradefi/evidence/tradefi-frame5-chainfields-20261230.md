# 链上台账 + journal 美元估值（第 5 帧实测）

- 2026-12-30 01:01:31 开始，01:13 完成实测。隔离容器 `tradefi-frame5-0103`（本轮新建，`127.0.0.1:5440`，库 `frame5`）；Next dev 3101 隔离 env；schema 序列=第 3/4 帧全套 + 本帧两份新迁移；种子=用户 A/作者 C + 预算 1000.000000 + 已发布策略 + tick 100000000000；未触前端/集成树；草稿闸与已解除 503 无回退；未提交未推送。
- 如实记录一次失败：估值表首版用复合 FK `(fill_id,asset)→journal` 被拒（`no unique constraint matching given keys`）——journal 每个 fill 的 BTC 腿按设计含 customer+clearing 两行，(fill_id,asset) 不唯一；改为 `fill_id→paper_sim.fills(id)` 单列 FK，估值按 `(fill_id,asset)` 成对唯一，与 journal 分录集一一对应（意图不变，DDL 注释已说明）。

## 新增 DDL

1. `scripts/tradefi-chain-txs.sql`：`tradefi_chain_txs`，列与约束按帧合同逐列落地——`network CHECK IN ('NILE','TRON','EVM')`、`txid UNIQUE`、`purpose CHECK IN ('settlement_publish','claim','fund')`、`fee_payer_role CHECK IN ('platform','recipient')`、energy/bandwidth/gas/gas_price、fee_native/fee_usd、usd_rate/usd_rate_source/valued_at、block_number/confirmed_at/status/batch_id/entitlement_id、created_at DEFAULT now()；每列中文 COMMENT；REVOKE ALL FROM PUBLIC（仅可信服务端写）。
2. `scripts/paper-journal-valuation.sql`：`paper_sim.journal_valuation`（PK(fill_id,asset)、usd_units/usd_rate/usd_rate_source/valued_at、immutable 触发器复用 `paper_sim.immutable_record`，历史估值禁改禁删，汇率错只能追加冲正行）；`record_fill` CREATE OR REPLACE——分录写入后追加估值（BTC 腿 usd=gross、rate=成交价/1e6、source='sim_quote'；USDT 腿 usd=净额、rate=1、source='stablecoin'）；**既有列与金额语义零改动**，同 external_id 回放走幂等早退分支不重复估值。

## 实测输出（真实 HTTP 全链路 + 容器内 psql 核验）

| 断言 | 实测 |
|---|---|
| 成交后估值两行（0.001 BTC @100000） | `BTC usd=100000000 rate=100000.000000000000 src=sim_quote`（=100 USD）；`USDT usd=100020000 rate=1 src=stablecoin`（=净额 100.02） |
| 回放不重复估值 | 同信号重复投 3 次：`valuation_rows_after_replay=2`、`sim_fills=1` |
| fee_payer_role 越界拒绝 | `violates check constraint "tradefi_chain_txs_fee_payer_role_check"` |
| txid 重复拒绝 | `violates unique constraint "tradefi_chain_txs_txid_key"` |
| 估值不可改 | `UPDATE journal_valuation` → `immutable simulation record` |
| 查询接口无回退 | `/portfolio`=`cash 899.980000 / reserved 1000.000000 / available 0.000000 / equity 999.980000 / netPnl -0.020000 / positions[{qty 0.00100000, mark 100000.000000}] / fees 0.020000`；`/fills` 同第 4 帧形状——与帧 4 逐字一致 |
| 单测/类型 | jest 12 套件 50 过 0 红 |

## 汇率口径说明

- 测试期：`sim_quote`（BTC 腿=成交报价快照价/1e6，来自 `paper_sim.quotes`，由服务端可信模拟引擎登记）、`stablecoin`（USDT 腿 rate=1）。
- 生产期：换 Chainlink 数据流或交易所中间价，**只改 `usd_rate_source` 取值与写入路径，不改表结构与既有行**；历史估值不可改，汇率错走追加冲正行（冲正入口为下帧工作，本帧先锁死不可变）。
- 链上手续费（TRX/ETH 原生币）美元估值同口径存 `fee_usd_units`+`usd_rate`+`usd_rate_source`+`valued_at`，测试网（NILE）与主网共用本表，`network` 区分。

## 复跑命令清单

```bash
C=tradefi-frame5-$(date +%H%M)
docker run -d --name $C -p 127.0.0.1:5440:5432 -e POSTGRES_PASSWORD=frame5 -e POSTGRES_DB=frame5 postgres:16-alpine
until docker exec $C pg_isready -U postgres -q; do sleep 1; done
cd /Users/aricredemption/Projects/Protocol-Bank-sol
for f in scripts/tradefi-b1.sql scripts/tradefi-budget.sql scripts/tradefi-follows.sql scripts/tradefi-signals.sql scripts/paper-ledger-b3.sql scripts/paper-fee-entry.sql scripts/paper-http-entry.sql scripts/paper-reconciliation.sql scripts/paper-sim-market.sql scripts/paper-journal-valuation.sql scripts/tradefi-chain-txs.sql; do
  docker exec -i $C psql -X -q -v ON_ERROR_STOP=1 -U postgres -d frame5 < $f || exit 1; done
# 种子同前帧（认证三表含全部列、A/作者 C、预算、策略+修订、tick 100000000000）
DATABASE_URL='postgresql://postgres:frame5@127.0.0.1:5440/frame5' DIRECT_DATABASE_URL="$DATABASE_URL" pnpm exec next dev --port 3101 &
# A confirm→201；作者 C 投 seq1 → 成交；核验：
docker exec $C psql -X -tA -U postgres -d frame5 -c "SELECT asset,usd_units,usd_rate,usd_rate_source FROM paper_sim.journal_valuation"
docker exec $C psql -X -tA -U postgres -d frame5 -c "INSERT INTO tradefi_chain_txs(network,txid,purpose,asset,amount_units,fee_payer_role) VALUES ('NILE','tx-bad','fund','USDT',1,'user')"   # 期望 CHECK 拒
docker rm -f $C   # 收尾
```

## 局限与剩余缺口

- 冲正（reversal）只有"不可变+只能冲正"的约束基础，冲正写入入口/对账视图未实现（下帧）。
- `tradefi_chain_txs` 写入口未接任何服务流程（结算上链/claim/fund 均未触发真实链交易；本帧只交付台账与约束，TRON Nile 只读与签名流程在库外已有证据）。
- 估值只在成交入账时写一次；持仓期 mark-to-market 的逐日估值重估未实现（`positions[].mark` 查询侧仍是最新 tick 实时计算）。
