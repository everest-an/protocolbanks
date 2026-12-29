# Follow 生命周期 actions：pause/resume/stop（第 6 帧实测）

- 2026-12-30 01:27:05 开始，01:42 完成实测。隔离容器 `tradefi-frame6-0131`（本轮新建，`127.0.0.1:5441`，库 `frame6`）；Next dev 3101 隔离 env；schema 序列=第 5 帧全套（含估值与链上台账迁移）；种子=用户 A/B/作者 C + 预算各 1000.000000 + 已发布策略 + tick 100000000000；未触前端/集成树；草稿闸与已解除 503 无回退；未提交未推送。
- 如实记录两处过程问题：①编辑 `follows.ts` 时一次锚点失误误删 `getFollows` 开头四行，同帧立即修复（终态与原版一致，jest 全绿佐证）；②实测抓到真 bug——`/portfolio` 只聚合 `status='active'` 的 follow，stop(keep) 后仓位从个人组合消失（cash=0/positions=[]），违背"keep 仓位并入个人持仓"；修复为跨生命周期状态聚合（余额/持仓是钱必须永远可见；新信号门禁仍由 execution-engine 的 `status='active'` 把守）。

## 实现

- `lib/server/tradefi/follows.ts` 新增 `followAction(owner, followId, key, input)`：事务内 `set_config('tradefi.subject',…,true)`（服务端注入）；行级 `FOR UPDATE` + `expectedVersion` 乐观锁；幂等复用既有 `tradefi_follow_requests`（route=`action:<followId>`，同 key 异体 409）；状态机 active→paused→active、active/paused→stopping→stopped、stopped 终态（`STOPPED_FINAL` 409 不可恢复）；pause/stop 撤未成交开仓单（本引擎即时成交、无未决单，存在时按合同返回 202）；stop(keep) 保留 paper 账户（仓位经 `/portfolio` 聚合继续可见）；stop(close) 在**唯一受控入口**平仓（tick 为 mark：`register_quote` → `http_create_order` → `http_record_fill`，订单 `o:<fid>:stop`、外部号 `f:stop:<fid>` 确定性幂等），无仓位直接停。
- `app/api/tradefi/v1/follows/[id]/actions/route.ts`（新）：zod 严格校验（stop 必带 exit）；pending→202、其余 200；错误映射 `FOLLOW_NOT_FOUND`→404、`VERSION_CONFLICT`/`ACTION_INVALID`/`STOPPED_FINAL`→409（follow-http.ts 扩展）。
- `execution-engine.ts` 无需改动：既有 `WHERE … AND status='active'` 天然跳过 paused/stopped/stopping follow（暂停后信号不产生新订单的机制）。
- `paper-queries.ts`：portfolio 聚合去掉 `status='active'` 过滤（见上）。

## 状态机覆盖表（真实 HTTP 全矩阵）

| 用例 | 请求 | 实测 |
|---|---|---|
| active→paused | A pause ev=1 | 200 `{version:2,status:"paused"}` |
| 暂停后信号不产生新订单 | paused 时投 seq2 | 200 accepted，`fills=1` 不变（引擎跳过）|
| paused→active | resume ev=2 | 200 `{version:3,status:"active"}` |
| active→stopped(keep) | stop exit=keep ev=3 | 200 `{version:5,status:"stopped",exit:"keep"}`（stopping→stopped 两段各 +1）；A portfolio=`cash 899.980000, positions[0.00100000]` 保留 ✓ |
| stopped 不可恢复 | ev=4 pause / ev=5 pause | 409 `VERSION_CONFLICT`（陈旧）/ 409 `STOPPED_FINAL`（精确版本）|
| 陈旧 expectedVersion | ev=999 | 409 `VERSION_CONFLICT` |
| 跨用户 | B 对 A 的 followId actions | 404 `FOLLOW_NOT_FOUND`（不泄露存在性）|
| 幂等键重放 | 同 key 重放 pause ev=1 | 200 返回缓存响应；同 key 异体走既有 409 机制 |
| stop(close) 受控平仓 | B stop exit=close ev=1（持 0.001@100000） | 200 `{status:"stopped",closedQty:"0.00100000"}`；B portfolio=`cash 999.960000, positions=[]`（=1000−0.04 双边费 ✓API.md 口径）|
| 对账 | 全部成交 | `paper_sim.reconciliation` 3 条全 `OK` |
| 单测/类型 | jest+tsc | 12 套件 50 过 0 红；tsc 0 tradefi 错误 |

## 复跑命令清单

```bash
C=tradefi-frame6-$(date +%H%M)
docker run -d --name $C -p 127.0.0.1:5441:5432 -e POSTGRES_PASSWORD=frame6 -e POSTGRES_DB=frame6 postgres:16-alpine
until docker exec $C pg_isready -U postgres -q; do sleep 1; done
cd /Users/aricredemption/Projects/Protocol-Bank-sol
for f in scripts/tradefi-b1.sql scripts/tradefi-budget.sql scripts/tradefi-follows.sql scripts/tradefi-signals.sql scripts/paper-ledger-b3.sql scripts/paper-fee-entry.sql scripts/paper-http-entry.sql scripts/paper-reconciliation.sql scripts/paper-sim-market.sql scripts/paper-journal-valuation.sql scripts/tradefi-chain-txs.sql; do
  docker exec -i $C psql -X -q -v ON_ERROR_STOP=1 -U postgres -d frame6 < $f || exit 1; done
# 种子同前帧（认证三表全列、A/B/作者 C、预算 1000.000000、策略+修订、tick 100000000000）
DATABASE_URL='postgresql://postgres:frame6@127.0.0.1:5441/frame6' DIRECT_DATABASE_URL="$DATABASE_URL" pnpm exec next dev --port 3101 &
B='http://127.0.0.1:3101/api/tradefi/v1'   # CSRF 三件套同前帧
# A preview→confirm(201,v=1)→投 seq1→POST $B/follows/<id>/actions
# {"expectedVersion":1,"action":"pause"} → 200 paused；再投信号→fills 不变
# {"expectedVersion":2,"action":"resume"} → 200 active
# {"expectedVersion":3,"action":"stop","exit":"keep"} → 200 stopped，仓位保留
# {"expectedVersion":5,"action":"pause"} → 409 STOPPED_FINAL
docker rm -f $C   # 收尾
```

## 局限与剩余缺口

- 202 未决订单路径已实现（pending 分支→202+status='stopping'），但即时成交引擎不产生未决单，HTTP 层未触发实测；引入挂单队列后需补真实 202 场景。
- stop(keep) 的"并入个人持仓"实现为账户保留+组合聚合视图；独立"个人主账户"与跨账户划转不存在于当前 schema（发明划转=越线，未做）。
- stop(close) 预算层 reservedCash 仍保守占用（tradefi-budget 注释：保守保留直到有对账后释放路径）；预算释放属结算/对账帧工作。
- paused 状态下 stop(close) 同样可用（active/paused→stopping 均合法），已由状态机覆盖但未单独实测该组合。

---

# 6b 修订：actions 响应对齐 Follow 完整契约（01:38:37–01:51）

- 前端 SEG5-r2 崩溃根因：actions 只返回 `{id,version,status}`，缺契约 Follow 形状。修订：`app/api/tradefi/v1/follows/[id]/actions/route.ts` 全部分支（含 202 pending）统一改为复用帧 4 已对齐的 `getFollows` 详情组装器，响应 = 与 `GET /follows/{id}` 完全一致的快照。
- 断言（双层）：①jest 新增 2 条（`__tests__/tradefi/follow-http.test.ts`）——mock 同一组装器，断言 actions 响应 `Object.keys` ≡ GET 详情字段集、202 也附当前快照；②隔离容器真实 HTTP——pause/resume/stop(keep) 三响应逐字段与 GET 对照，`keys_equal=true`（keyset 18 字段：authorReturnBps,config,createdAt,fees,followerReturnBps,id,lastSignalAt,netPnl,openOrders,positionQty,reason,residualQty,revisionId,skipReason,status,strategyId,strategyName,version）。
- 实测路径（复用仍隔离的 frame6-0131 容器）：A 钱包预算已被 stopped follow 保守占用 → 新 preview 正确返回 422 `BUDGET_EXCEEDED`（reserve 保守保留语义 ✓，如实记录）；可信 bootstrap 将 A 钱包调至 2000 后 confirm 201 → 新 follow 依次 pause(v2)/resume(v3)/stop-keep(v5)，三响应均完整 Follow 形状且字段集相等；positionQty/fees/netPnl 随快照实时（keep 持仓 0.001 仍在）。
- 如实记录：dev server 对改后路由的连续快速 POST 出现过空响应体瞬态（连接层丢弃、未落库——空响应那次后续用相同 ev=1 重放成功执行 pause，证明未提交、幂等语义未破）；单发即正常，已在复跑命令建议中加"单发+校验响应非空再断言"。
- 单测：52 过 0 红（原 50 + 6b 新增 2）；tsc 0 tradefi 错误。202 pending 分支 HTTP 层仍未触发（无未决单），由单测覆盖。
- 复跑：同本文件上方 frame6 命令建库起服后——confirm→`POST /follows/<id>/actions`（pause/resume/stop-keep 各带新 Idempotency-Key、expectedVersion 递增）→ 同 URL `GET /follows/<id>` 比对 `Object.keys` 相等。
