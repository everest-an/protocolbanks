# 查询响应对齐 API.md 契约（第 4 帧实测）

- 2026-12-30 00:57:25 开始，01:15 完成实测。隔离容器 `tradefi-frame4-0104`（本轮新建，`127.0.0.1:5439`，库 `frame4`）；Next dev 3101 隔离 env；schema 序列同第 3 帧（含 `tradefi-signals.sql`、`paper-sim-market.sql`）；种子=用户 A/B/作者 C + 预算各 1000.000000 + 已发布策略 + tick 100000000000；未触前端/集成树；草稿闸与已解除 503 无回退；未提交未推送。

## 改动（只动响应形状，不动账本语义）

- `lib/server/tradefi/follows.ts getFollows`：详情/列表逐 follow 从权威源补齐——余额=旧账户表、费用=journal 按 order→account 聚合、openOrders=未满成订单**数组**（无则 `[]`，禁 null）、positionQty=账户 BTC（8 位）、netPnl=账户值−跟单预算、lastSignalAt=旧账 fill 时间、strategyId/strategyName（跟随时快照）、revisionId；`reason` 由常驻 `'SIMULATION_NOT_CONNECTED'` 改为正常 `null`。
- `lib/server/tradefi/paper-queries.ts`：portfolio 改契约 9 字段 + `positions[]`（元素恰为 `followId,symbol,qty,mark`，无持仓 `[]`）；orders/fills/ledger 字段名对齐 API.md 第 23 行清单（id,signalId,followId,side,qty,filledQty,status / id,orderId,qty,price,serviceFee,venueFee,at / id,fillId,asset,delta,type,at），语义不变。
- 分层口径修正（实测抓到的真 bug）：首版 `parseNumeric` 把 `'1000.000000'` 截断为 1000 致 `reservedCash="0.001000"`；改用既有 `parseUnits`。随后发现 `availableCash` 跨层相减出 `-100.020000`——按 API.md 41 行（预算层 availableCash=cash−reservedCash）与 47 行（执行层 cash=equity 样本）分层：cash/equity/netPnl/positions=执行层，reservedCash/availableCash=预算层（钱包 1000−预留 1000=0）。

## 响应样本对照表（真实 HTTP，A confirm 后逐字段）

| 契约（API.md） | 实测（确认后、开仓信号前） | 实测（持仓中） |
|---|---|---|
| `/portfolio` currency,cash,reservedCash,availableCash,equity,netPnl,dayPnl,positions[],fees | `1000.000000 / 1000.000000 / 0.000000 / 1000.000000 / 0.000000 / 0.000000 / [] / 0.000000` 全字段齐 | `cash=899.980000, reservedCash=1000.000000, availableCash=0.000000, equity=999.980000, netPnl=-0.020000, dayPnl=-0.020000, positions=[{followId,symbol:"BTC/USDT",qty:"0.00100000",mark:"100000.000000"}], fees=0.020000` |
| positions 元素恰含 followId,symbol,qty,mark | `[]`（无持仓合法空集） | 元素 keys=`["followId","symbol","qty","mark"]` ✓ |
| `/follows/{id}` 详情附 openOrders,positionQty,netPnl,fees,lastSignalAt,skipReason,authorReturnBps,followerReturnBps + strategyId,strategyName,revisionId | `openOrders=[]`（Array.isArray=true）、`positionQty="0.00000000"`、`netPnl/fees="0.000000"`、strategyId=`33333333-…`、strategyName=`Frame4 Strategy`、revisionId=`22222222-…` | `positionQty="0.00100000"`、`netPnl="-0.020000"`、`fees="0.020000"`、`lastSignalAt` 非空、`openOrders=[]` |
| `/orders` id,signalId,followId,side,qty,filledQty,status | — | `{"id":"o:<fid>:sig-1","signalId":"sig-1","followId":"<fid>","side":"buy","qty":"0.00100000","filledQty":"0.00100000","status":"filled"}` |
| `/fills` id,orderId,qty,price,serviceFee,venueFee,at | — | `{"id":"1","orderId":"o:…","qty":"0.00100000","price":"100000.000000","serviceFee":"0.020000","venueFee":"0.000000","at":"2026-12-29T16:59:14.005Z"}` |
| `/ledger` id,fillId,asset,delta,type,at | — | `{"id":"1:BTC:clearing","fillId":"1","asset":"BTC","delta":"-0.00100000","type":"clearing","at":"…"}` |

数字一致性：开仓后 equity=999.980000=cash 899.98 + 0.001×100000，netPnl=−0.020000=equity−预算（含 0.02 手续费）——与 API.md 47 行费用口径一致；引擎数字（1009.958000/989.962000）第 3 帧已逐字验证，本帧未改引擎与账本语义。jest 12 套件 50 过 0 红；tsc 0 tradefi 错误。

## 复跑命令清单

```bash
C=tradefi-frame4-$(date +%H%M)
docker run -d --name $C -p 127.0.0.1:5439:5432 -e POSTGRES_PASSWORD=frame4 -e POSTGRES_DB=frame4 postgres:16-alpine
until docker exec $C pg_isready -U postgres -q; do sleep 1; done
cd /Users/aricredemption/Projects/Protocol-Bank-sol
for f in scripts/tradefi-b1.sql scripts/tradefi-budget.sql scripts/tradefi-follows.sql scripts/tradefi-signals.sql scripts/paper-ledger-b3.sql scripts/paper-fee-entry.sql scripts/paper-http-entry.sql scripts/paper-reconciliation.sql scripts/paper-sim-market.sql; do
  docker exec -i $C psql -X -q -v ON_ERROR_STOP=1 -U postgres -d frame4 < $f || exit 1; done
# 种子同第 3 帧（认证三表含全部列、A/B/作者 C、预算 1000.000000、策略+修订、tick）
DATABASE_URL='postgresql://postgres:frame4@127.0.0.1:5439/frame4' DIRECT_DATABASE_URL="$DATABASE_URL" pnpm exec next dev --port 3101 &
B='http://127.0.0.1:3101/api/tradefi/v1'   # CSRF 三件套：Cookie 'pb_session=…; __csrf=t2' + 'x-csrf-token: t2'
# A preview→confirm(201)→GET $B/follows/<id> 与 $B/portfolio 对照上表；
# 作者 C POST $B/signals(seq1 targetBps=1000, observedAt=服务器UTC过去时刻)后复查持仓态两接口
docker rm -f $C   # 收尾
```

## 局限与剩余缺口

- `authorReturnBps`/`followerReturnBps`/`skipReason` 仍为 `null`（收益曲线与跳过原因尚无数据源，属收益/风控帧工作）；数组类字段全部为数组，标量 null 不会被 `.length` 访问路径击穿（前端崩溃根因已消除）。
- `dayPnl` 当前恒等于 `netPnl`（全部成交同日、无日切概念），日切引入后需按 UTC 日分组。
- `venueFee` 恒为 `0.000000`（模拟双边费全归平台，API.md 47 行口径）；接真实场所后需拆分。
- `mark` 取最新可信 tick；无 tick 时 mark=null（本环境引擎始终有 tick，未触发该分支的 HTTP 实测）。
