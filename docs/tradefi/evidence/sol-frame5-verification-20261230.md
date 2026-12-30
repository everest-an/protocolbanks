# 第 5 帧：主会话独立复验（01:00–01:02 CST）

- 目的：交付链路（帧 1–4）移交前，主会话亲自复跑关键验证。未改任何代码；未提交未推送。
- 环境：帧 4 遗留容器 `tradefi-frame4-0104`（127.0.0.1:5439，库 `frame4`）+ 仍在监听的 Next dev 3101。复验开始前确认：会话哈希与令牌推导一致（A/B/C 三身份）、`paper_sim.fills=1`、最新 tick=100000000000。

## 复验结果（全部真实 HTTP / SQL，本轮亲测）

| 验证项 | 结果 |
|---|---|
| A `GET /portfolio` | cash=899.980000、equity=999.980000、netPnl=−0.020000、positions 1 条（0.00100000 @100000）、fees=0.020000、reservedCash=1000.000000、availableCash=0.000000 —— 与帧 4 证据逐字一致 |
| A `GET /follows` | 完整契约字段：openOrders=[]（数组）、positionQty=0.00100000、strategyId/strategyName/revisionId、lastSignalAt 非空、skipReason/authorReturnBps/followerReturnBps=null |
| A `GET /orders` / `/fills` / `/ledger` | 真实数据非空集：orders 1 条 filled、fills 1 条 serviceFee=0.020000、ledger 5 条复式分录（customer/clearing/fee_revenue 按 BTC/USDT） |
| 跨用户隔离 | B 与 C 各自 portfolio/orders 均为空/零，读不到 A 的任何仓位、订单、流水 |
| 匿名访问 | `GET /portfolio` 无 cookie → 401 |
| 数据库对账 | `paper_sim.reconciliation` 唯一一条 status=OK（mapping_count=1）；ledger_fill_id 一一对应；fee_revenue 总和=20000 |
| 单测/类型/lint | `pnpm exec jest __tests__/tradefi --runInBand --silent` 12 套件 50 过 0 红（3 跳过为集成门控项）；`tsc --noEmit` 无 tradefi 错误；eslint（tradefi 目录全量）0 问题 |

## 数字独立复算

- 开仓：1000−100−0.02=899.98 ✓；equity=899.98+0.001×100000=999.98 ✓；netPnl=999.98−1000=−0.02 ✓
- 分录：USDT customer −100.020000 + clearing +100.000000 + fee_revenue +0.020000 = 0 ✓；BTC ±0.00100000 = 0 ✓

## 当前整体状态（如实）

- 已落地（本地隔离实测）：策略存储、信号存储、跟随 preview/confirm 201、执行引擎（信号→订单→成交经唯一受控入口）、四查询真实读数、对账视图、权限包装入口（`paper_http_entry.sql`）。
- 固定样本逐字命中：1009.958000 / 989.962000 / 0.020000 / 0.022000（帧 3 证据，本轮未重跑引擎数字——帧 4 库只走了 seq1）。
- 未完成：风控闸（lossLimitBps/maxSlippageBps 执行层拦截）、authorReturnBps/followerReturnBps 收益曲线、真实浏览器 I1b 端到端、C2 测试网（BLOCKED 无授权）、正式提交。
- 本轮未启动新工作，仅复验。
