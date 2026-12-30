# 执行引擎接线 + 全链路真实成交（第 3 帧实测）

- 2026-12-30 00:42:54 开始，01:03 完成实测。隔离容器 `tradefi-frame3-0048`（本轮新建，`127.0.0.1:5438`，库 `frame3`，network 仅 loopback 发布）；Next dev 3101 以隔离 env 指向该库；未触前端树/集成树；`tradefi_execution` 草稿闸原样未动；第 2 帧已解除的 503 无回退；未提交未推送。
- 隔离库应用序列：`tradefi-b1.sql`、`tradefi-budget.sql`、`tradefi-follows.sql`、`paper-ledger-b3.sql`、`paper-fee-entry.sql`、`paper-http-entry.sql`、`paper-reconciliation.sql`、`paper-sim-market.sql`（新增：可信模拟行情 tick 表）、`tradefi-signals.sql`（首跑遗漏致 503 DATABASE_UNAVAILABLE，补后通过——如实记录）。种子=用户 A/B/作者 C（session sha256）+ 预算账户各 1000.000000 + 已发布策略（作者=C）+ 初始 tick 100000000000。
- 排障记录（如实）：①信号 observedAt 落在服务器时钟之后两次被正确拒绝 400（服务器 UTC=12-29 16:45，本地已 12-30）——属时钟口径差，非缺陷；②`tradefi-signals.sql` 漏应用见上。

## 接线（单写入者，全部经唯一受控入口）

- `lib/server/tradefi/execution-engine.ts`（新）：信号→对每个 active follow 用自身 equity 定目标（`floor8(净资产×targetBps/10000÷参考价)`，BigInt 精确整数），差额生成订单；成交经 `paper_sim.http_create_order`/`paper_sim.http_record_fill`（第 1 帧 SECURITY DEFINER 受控入口，主体=跟随者，事务内 `set_config('tradefi.subject',…,true)`）；order-state.ts `applyFill` 出状态；每 follow 独立事务+try/catch（单用户失败不阻断他人）；订单 id `o:<followId>:<signalId>`、外部成交号 `f:<signalId>:<followId>` 确定性→重放天然幂等。
- `app/api/tradefi/v1/signals/route.ts`（新）：作者身份来自会话；价格来自 `paper_sim.market_ticks` 最新 tick（服务端可信模拟引擎登记，客户端 JSON 不携带任何金额/价格）；SignalStore 校验（同版本同信号异体 409、乱序 409、过期/未来观测 400、非作者 404）。
- `lib/server/tradefi/follows.ts`：导出 `pool`/`transaction`/`subject` 复用；`scripts/paper-sim-market.sql` 新增 tick 表（REVOKE FROM PUBLIC）。

## 全链路实测（真实 HTTP + 受控 psql 推进行情）

| 步骤 | 结果 |
|---|---|
| A confirm follow（预算 1000） | 201 |
| 作者 C 投 seq1 targetBps=1000 @100000 | 200 accepted；executions buy 100000；fillId=1 |
| 开仓后 A /portfolio | usdt=**899980000**（899.98=1000−100−0.02）、btc=**100000**；fills gross=100000000、fee=**20000**（0.020000 ✓API.md） |
| 行情推至 110000，投 seq2 targetBps=0 | sell 100000；fee=22000（0.022000 ✓）；A 余额=**1009958000 = 1009.958000** ✓逐字命中 API.md 主样本，netPnl=9.958000 |
| 同 sig-2 重复投 10 次 | sim_fills=2、ledger_fills=2（不重复入账）|
| 乱序（seq2+新 signalId） | 409 CONFLICT |
| 过期信号 | 400 INVALID_INPUT |
| 非作者（B）发信号 | 404 NOT_FOUND（不泄露存在性）|
| B follow 后 seq3 buy@100000、行情 90000 后 seq4 targetBps=0 | B 卖出 fee=18000（0.018）；B 余额=**989962000 = 989.962000** ✓逐字命中 API.md 亏损变体 |
| 多跟随扇出 | seq3/seq4 同时驱动 A、B 两 follow 各自独立 equity sizing 与成交，互不串账 |
| 对账 | `paper_sim.reconciliation` 6 条全 `OK`；`journal_balance=0`；总成交 6 笔与旧账 ledger_fill_id 一一对应 |
| 单测/类型 | jest 12 套件 50 过 0 红；tsc 无 tradefi 错误 |

订单/成交查询真实化：`GET /orders`、`/fills`、`/ledger` 返回上表真实数据（空集仅当无信号时合法）；A/B 各自只见自己的行（owner 过账 subject 过滤）。

## 复跑命令清单（每轮新建容器；关键步骤）

```bash
C=tradefi-frame3-$(date +%H%M)
docker run -d --name $C -p 127.0.0.1:5438:5432 -e POSTGRES_PASSWORD=frame3 -e POSTGRES_DB=frame3 postgres:16-alpine
until docker exec $C pg_isready -U postgres -q; do sleep 1; done
cd /Users/aricredemption/Projects/Protocol-Bank-sol
for f in scripts/tradefi-b1.sql scripts/tradefi-budget.sql scripts/tradefi-follows.sql scripts/tradefi-signals.sql scripts/paper-ledger-b3.sql scripts/paper-fee-entry.sql scripts/paper-http-entry.sql scripts/paper-reconciliation.sql scripts/paper-sim-market.sql; do
  docker exec -i $C psql -X -q -v ON_ERROR_STOP=1 -U postgres -d frame3 < $f || exit 1; done
# 种子（认证三表含 address/device_fingerprint/ip_address/user_agent 列、session sha256、A/B 预算 1000.000000、
# 策略 published_revision='22222222-2222-4222-8222-222222222222' 作者=C、tick 100000000000）
DATABASE_URL='postgresql://postgres:frame3@127.0.0.1:5438/frame3' DIRECT_DATABASE_URL="$DATABASE_URL" pnpm exec next dev --port 3101 &
B='http://127.0.0.1:3101/api/tradefi/v1'   # CSRF 三件套同第 2 帧；A confirm→201
curl -X POST -H 'Cookie: pb_session=isolated-test-session-c; __csrf=t2' -H 'x-csrf-token: t2' -H 'Idempotency-Key: k' -H 'Content-Type: application/json' \
  -d '{"signalId":"sig-1","revisionId":"22222222-2222-4222-8222-222222222222","sequence":1,"symbol":"BTC/USDT","targetBps":1000,"observedAt":"<服务器UTC过去时刻>","expiresAt":"<未来>"}' $B/signals
# 行情推进（可信模拟引擎，非客户端）：docker exec $C psql -U postgres -d frame3 -c "INSERT INTO paper_sim.market_ticks(price_units) VALUES (110000000000)"
docker rm -f $C   # 收尾
```

## 局限与剩余缺口

- 行情推进目前是受控 psql 直插 tick（模拟引擎的可信位）；生产化需独立行情进程走受控登记入口。
- 目标数量公式按 API.md「当前跟随净资产」口径实现，未含未决净量项（本帧订单即时成交、无挂单队列）；引入挂单后需补「减去未决净量」与滑点/风控闸。
- 信号扇出为同步串行执行；跟随者数量增大后需改异步队列（合同允许单用户失败隔离已具备）。
- 风控闸（lossLimitBps 暂停、maxSlippageBps）尚未接入引擎——信号层字段已校验存储，执行层拦截为下一帧工作。
- 金额断言基于 API.md 47 行固定样本（1009.958000/989.962000/0.020000/0.022000）全部逐字命中；无主网、无真实资金。
