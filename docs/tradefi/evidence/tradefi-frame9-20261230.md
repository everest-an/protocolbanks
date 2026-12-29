# R7 帧 — Astra 终审遗留收敛（frame9）

- 2026-12-30 04:22:41 CST 开帧。隔离容器 tradefi-r7（新建，127.0.0.1:5454，loopback）；Next dev 3107；bootstrap 一键。不触前端树；草稿闸与已解除 503 原样；无真实资金。

## 1. P2·高 — 作者策略契约接线（commit 2ce54ce1）

- RED 锚：接线前 `POST /strategies` 405（API.md 作者 POST 契约 vs 路由仅 GET——修复前路由文件即证据）。
- 接线：`POST /strategies`（createDraft）、`POST /strategies/{id}/revisions`（revise）、`POST /strategies/{id}/publish`（publish），全部架在既有 StrategyStore 上；作者身份仅来自会话（followIdentity：会话+CSRF+幂等键）；zod 镜像 store 校验；错误映射 strategyFailure（FORBIDDEN 403 / NOT_FOUND 404 / CONFLICT 409 / INVALID_INPUT 400）。
- 隔离容器真实 HTTP 七断言全绿：作者建 201 draft v1 → 修订 200 draft v2 → 发布 200 published v3 → 公开 GET /strategies 可见（id 命中）→ 非作者修订 404（API.md「私有 404」、store 语义 NOT_FOUND 不泄露存在性——委托文写 403，按合同与 store 取 404，如实记录）→ 未核验信号源建草稿 403 → 旧版本号发布 409 VERSION_CONFLICT。

## 2. H1 提交（同一 commit 2ce54ce1）

- tradefi-hl-feed.ts、tradefi-h1-feed-status.sql、h1 证据入 PR 分支；feed_status 加入 bootstrap 迁移序。h0 审计件已在 2ee242f0 入库（R6）。jest tradefi 92 绿 + tsc 0 后推送。

## 3. P7 — 三个静默跳过的 PG 集成测试实跑

- 环境已存在：本机容器 tradefi-sol-test-db 内 55432 独立 postmaster（角色 tradefi_b1、库 tradefi_b1_strategies、三表齐）。`TRADEFI_B1_INTEGRATION=1 jest strategy-store.test.ts` → **4/4 全绿**：source 所有权/版本冲突/发布隔离、撤销源发布复检（草稿原样 version=1/draft/NULL）、注入触发器回滚隔离 + SQL 注入探针。
- 可失败性由构造保证：断言精确错误码 + 行级等值 + 注入式失败触发器（改语义即红）；不再需要新断言。

## 4. P8 — 双账本对账说明（API.md 新节）

- 「双账本对账关系（paper 账务）」：entries=余额权威、journal=成交/费用明细、journal_valuation+冲正伴随、paper_sim.reconciliation 对齐视图与恒等检查，引用既有脚本路径。

## 5. P6 — /_document PageNotFoundError 定性：真实 bug（已修）

- 全停本机 next dev；干净 worktree（/tmp/r7-build @ 2ce54ce1，无 .env.local）`pnpm install --frozen-lockfile && pnpm build` → **复现失败**：`Failed to collect page data for /api/tradefi/v1/signals`（exit 1）。
- 根因：`follows.ts pool()` 在 DATABASE_URL 缺失时抛 `DATABASE_UNAVAILABLE`，而 signals/strategies 等 4 条路由在**模块顶层** `new *Store(pool())`——构建期 page-data 收集导入路由模块即抛。集成树此前不炸只是因为 .env.local 恰好存在：属环境敏感的真实缺陷（构建产物不完整即 /_document PageNotFoundError 一类症状的同类根因）。
- 修复：四处 store 构造移入 handler（pool() 全局缓存，每请求构造零成本）。同 worktree 重建 → **exit=0**，路由表完整输出。jest tradefi 92 绿 + P7 集成 4/4 复验后随帧推送。

## 6. 种子单位错位影响面评估（Astra 提示，逐项口径核对）

背景：R1 种子曾把 `tradefi_budget.accounts.cash` 写成整数单位（1000000000），代码层按十进制 USDT `parseUnits(cash,6)` 解析；2ee242f0 修正。

**未受影响（口径独立于 tradefi_budget.cash）：**
- API.md 固定样本 1009.958000/989.962000/费用 0.020000/0.022000——paper_ledger/paper_sim 口径（USDT 1e-6 整数），与预算层无交集；
- R2 分账 12600/6300/23100 与 12600/29400——paper_sim.journal fee_revenue；
- R3 风控 equity 939.98、H1 余额 1000000000→999964176、netPnl −0.035824——paper_ledger.accounts；lossLimitHit 用的 follows.budget 本就是十进制，正确；
- reservedCash 全部历史值（follows.budget 求和，十进制正确）；释放标记法（released_budget）逻辑与单位无关；
- 帧 1–8b 与 I1B 全部证据——并行会话自建种子用的是正确十进制口径（frame4/5 证据 availableCash=0.000000 精确为证），不受我 R1 种子影响。

**受影响（限我种子窗口的容器：R1 登录验证、Bug-A/B 红绿轮、R6 之前的 confirm 闸行为）：**
1. availableCash 显示值虚胀 1000 倍：R1 登录实测显示 1000000000.000000（应为 1000.000000）；Bug-A 红轮 999999000.000000（应 0.000000）；Bug-A 绿轮显示 1000000000.000000（应 1000.000000，语义「1000 USDT 恢复」正确）。这些值只出现在会话回报与 6829e6e7 commit message，**仓库内证据 .md 文件无任何错值**（grep 999999000/1000000000.000000 零命中）。
2. 额度闸失效：受影响容器内 reserve()/preview 的 BUDGET_EXCEEDED 不可能触发（available 虚胀恒过闸）——即 Bug-A 绿轮「confirm#2 复用成功」不能独立证明释放路径（错种子下恒过）。已在 2ee242f0 修正后全链重证：availableCash=1000.000000 精确、confirm#2 复用 201、confirm#3（未释放满额）preview 422 BUDGET_EXCEEDED、保留仓位/净盈亏口径不变。
3. 波及面结论：无任何入库证据文件或 API.md 合同数字需改写；修正后复验以 2ee242f0 的 R6 轮为准，Astra 拉该分支即可复算。
