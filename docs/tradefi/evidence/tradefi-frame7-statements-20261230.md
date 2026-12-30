# Statements 月度分账单：GET×2 + disputes + claim-preview（第 7 帧实测）

- 2026-12-30 01:50:26 开始，01:58 完成实测。隔离容器 `tradefi-frame7-0154`（本轮新建，`127.0.0.1:5442`，库 `frame7`）；Next dev 3101 隔离 env 且 `SHORT_DISPUTE_SECONDS=3` 加速异议窗；schema=前帧全套 + 本帧 `scripts/tradefi-statement.sql`；种子=A/B/作者 C + 预算各 1000.000000 + 已发布策略 + tick 100000000000；未触前端/集成树；草稿闸与已解除 503 无回退；未提交未推送。

## 实现

- `scripts/tradefi-statement.sql`：`tradefi_statement.statements`（UNIQUE(period,role,subject_id)、状态机 CHECK、attribution_mode）+ `disputes` 表；REVOKE FROM PUBLIC。
- `lib/server/tradefi/statements.ts`：`closePeriod`（按月 UTC 聚合 `paper_sim.journal` fee_revenue，经 fills→orders→follows→当前发布 revision 归属策略作者；作者 3000bps 向下取整；平台=总额−Σ作者 payable（尾差归平台，无渠道归平台）；`ON CONFLICT DO NOTHING` 冻结关账→重复关账不双计不重算）；`lazyAdvance`（读时推进 pending→review(+S/2)→payable(+S)，`SHORT_DISPUTE_SECONDS` 可配）；`disputeStatement`（pending/review→disputed、expectedVersion 乐观锁、payable 冻结）；`claimPreview`（仅 payable/funded，返回 network/contract/token/batchId/entitlementId/recipient/amountUnits）。
- 路由×5：`GET /statements?period`、`GET /statements/{id}`（明细+脱敏来源列表）、`POST /statements/close`（可信关账入口，生产需 ops 闸，文档已注明）、`POST /statements/{id}/disputes`、`POST /statements/{id}/claim-preview`；本人归属口径（`subject_id=会话主体`）。

## 实测输出（真实 HTTP，A 两笔成交 fee 0.020+0.022=0.042=42000 单位）

| 断言 | 实测 |
|---|---|
| 月账单作者 payable | **0.012600**（gross 0.042000 × 30% 精确，shareBps=3000，attributionMode=direct）|
| 无渠道平台留存 | platform 行 gross=42000、payable=**29400**（=SETTLEMENT.md 25 行"作者 12600、平台 29400"逐字命中）|
| 渠道拆分样本对照 | 42000→**12600/6300/23100**（SETTLEMENT 24 行）由同一 floor 公式算术验证；渠道归属未建模（gap），direct 路径已实测 |
| 明细来源 | `/statements/{id}` sources fee=[0.020000, 0.022000]（脱敏 externalRef 截断）|
| 重复关账不双计 | 二次 close created=[]，行数金额不变 |
| B 用户隔离 | `GET /statements?period=2026-11`（B）= `[]` |
| 状态机加速 | close=pending → (S=3s) 读时自动 review(v2) → payable(v3)；`funded→confirmed` 未触发（链上回执帧工作）|
| 异议 | pending 期 claim-preview→409；dispute ev=1 打偏→409 VERSION_CONFLICT、ev=2→200 `{disputeId,status:"disputed"}`；冻结后 payable=0.012600 不变、claim-preview 409 |
| payable→claim | 2026-12 关账（A 复利后 0.020199+B 0.020000 → 作者 payable=0.012059 自洽）→ 窗满 claim-preview **200** `{network:"NILE",contract:"TNSimClaimContract",token:"USDT",batchId:"batch:2026-12",entitlementId:"ent:<id>",recipient:<C>,amountUnits:"0.012059"}` |
| 对账/单测 | `paper_sim.reconciliation` 4 条全 OK；jest 12 套件 52 过 0 红；tsc 0 tradefi 错误 |

## 复跑命令清单

```bash
C=tradefi-frame7-$(date +%H%M)
docker run -d --name $C -p 127.0.0.1:5442:5432 -e POSTGRES_PASSWORD=frame7 -e POSTGRES_DB=frame7 postgres:16-alpine
until docker exec $C pg_isready -U postgres -q; do sleep 1; done
cd /Users/aricredemption/Projects/Protocol-Bank-sol
for f in scripts/tradefi-b1.sql scripts/tradefi-budget.sql scripts/tradefi-follows.sql scripts/tradefi-signals.sql scripts/paper-ledger-b3.sql scripts/paper-fee-entry.sql scripts/paper-http-entry.sql scripts/paper-reconciliation.sql scripts/paper-sim-market.sql scripts/paper-journal-valuation.sql scripts/tradefi-chain-txs.sql scripts/tradefi-statement.sql; do
  docker exec -i $C psql -X -q -v ON_ERROR_STOP=1 -U postgres -d frame7 < $f || exit 1; done
# 种子同前帧（认证三表全列、A/B/作者 C、预算、策略+修订、tick 100000000000）
DATABASE_URL='postgresql://postgres:frame7@127.0.0.1:5442/frame7' DIRECT_DATABASE_URL="$DATABASE_URL" SHORT_DISPUTE_SECONDS=3 pnpm exec next dev --port 3101 &
# A confirm→sig1 buy→tick 110000→sig2 close（fee 42000）→
# docker exec $C psql -U postgres -d frame7 -c "UPDATE paper_ledger.fills SET created_at='2026-11-15T12:00:00Z'"  # 可信模拟时钟回拨
# C 身份 POST /statements/close {"period":"2026-11"} → GET /statements?period=2026-11（作者 payable 0.012600）
# C：POST /statements/<id>/disputes（GET 后用当前 version）→ 200 disputed；claim-preview → 409；GET payable 冻结
# B confirm→投新信号→close 2026-12→等 S 秒→GET（payable）→claim-preview 200
docker rm -f $C   # 收尾
```

## 局限与剩余缺口

- 渠道归属（1500bps/with_channel）未建模：follows 无渠道字段，`attribution_mode` 恒为 `direct`；渠道拆分（6300/23100）目前由 floor 公式算术验证，落库需归属建模帧。
- `funded→confirmed` 未实测：claim 实际执行与链回执（"服务端只认核实后的链回执"）属链上帧；claim-preview 已按契约交付。
- 平台行 subject_id='platform' 无会话映射，HTTP 层仅作者/收款人口径可见；平台侧视图属运营面板工作。
- 退款/直接成本/负数结转（SETTLEMENT 第 9 条净额公式）本帧恒 0，未实现冲抵入口。
- `POST /statements/close` 为可信入口（会话门禁），生产需 ops/admin 闸。
