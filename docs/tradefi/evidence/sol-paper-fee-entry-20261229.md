# 独立模拟成交费用入口

- 北京时间 2026-12-29 23:25:00 开始，23:32:25 完成验证；仅 `tradefi-sol-test-db` network none 的新建库、虚构测试数据。`scripts/tradefi-paper-execution.sql` 的失败安全闸和 HTTP 503 不变。没有外网交易、生产密钥、提交或推送。
- 数据结构与入口：`scripts/paper-fee-entry.sql` 在现有 `paper_ledger` 基础上新建 `paper_sim.quotes`（最小单位价格、来源、UTC 时间）、`fee_versions`、`orders`（订单锁定报价、费率版本及 bps）、`fills`（逐笔数量、价格、名义金额、费用、关联旧账本）、`journal`（客户、清算、手续费收入按 BTC/USDT 复式分录）。`register_quote`、`create_order`、`record_fill` 是仅供可信本地模拟引擎数据库角色使用的函数；默认撤销 PUBLIC schema/table/function 权限。不可接收互联网用户任意 SQL，尚无独立角色分配和认证适配器。
- 固定 `paper-v1=2 bps` 是 PRD 的模拟测试费率，不代表真实授权或收入；报价通过可信本地模拟引擎注册，不能作为外部市场真实性证明。金额计算：`gross=floor(priceUnits*btcUnits/1e8)`，`fee=floor(gross*lockedBps/10000)`；入账函数不接受客户端净额或费率。所有账本写入处于同一 PostgreSQL 事务。
- RED：在新库 `tradefi_fee_red_2325` 先加载 `scripts/paper-ledger-b3.sql`，再运行 `__tests__/tradefi/paper-fee-entry.test.sql`，退出 3，`PAPER_SIM_RECORD_MISSING`。实现后同库测试退出 0。后来补报价和费率版本不可变断言，新库 `tradefi_fee_immut_red_2330` 退出 3，`quote mutation accepted`；修复后补订单费率不可变断言，新库 `tradefi_fee_lock_red_2333` 退出 3，`locked order fee mutation accepted`。
- GREEN：新库 `tradefi_fee_lock_green_2334` 执行上述两份 schema 和测试，退出 0；盈利 `1009.958000`，亏损 `989.962000`，部分成交 0.00040000 BTC、gross 40.000000 USDT、fee 0.008000 USDT；每笔每资产 journal 求和为零，十次同体回调不变，异体冲突和过量成交失败。注入 journal 写入异常及余额不足均验证旧账本、模拟成交和订单进度事务回滚。
- 补充在新库 `tradefi_fee_final_2331` 复跑更新后的测试，退出 0：明确断言部分成交客户 USDT 记账 −40008000、清算名义金额 40000000、独立费用收入 8000；调用入口没有净额参数，无法提交漏费净额。
- 并发：新库 `tradefi_fee_concurrency_2329`，加载 schema 和 `__tests__/tradefi/paper-fee-concurrency-setup.sql` 后，十个并行 psql 相同回调均返回 fill id 1；后续 DO 断言模拟成交、旧账本成交各 1 条，fee 8000 最小单位，cash 959992000，filled 40000，逐币种分录平衡，退出 0。
- 独立只读复核：profit=1009958000、loss=989962000、partial=959992000（USDT 最小单位）；两买卖样本费用分别 20000、22000、20000、18000，部分成交 8000；journal BTC 和 USDT 总和均 0；`tradefi_execution` 未安装。
- 复现：新建隔离空库后依次执行 `psql -X -v ON_ERROR_STOP=1 < scripts/paper-ledger-b3.sql`、`< scripts/paper-fee-entry.sql`、`< __tests__/tradefi/paper-fee-entry.test.sql`。并发测试须另建空库，先执行两个 schema 和 `__tests__/tradefi/paper-fee-concurrency-setup.sql`，再并发调用 `paper_sim.record_fill('race-order','race-quote','race-fill',40000)` 并检查持久数据。
- PostgreSQL `has_schema_privilege('public','paper_sim','USAGE')` 和 `has_function_privilege('public','paper_sim.record_fill(text,text,text,bigint)','EXECUTE')` 均为 false，DO 断言退出 0；尚未验证受限应用角色或旧账本入口权限。
- 范围与缺口：本地模拟入口的列示样本 PASS；旧 ledger 原始 `record_fill` 仍可绕过新入口，且真实服务身份、报价获取/新鲜度、锁费率治理、RLS/数据库角色、跟随预算联动、信号与风控、订单撤销恢复、前端和 HTTP 均未集成验证；不得宣称 I1b、实际交易或整项目通过。journal 与旧 ledger 存两套记录，尚需设计统一权威账本；失败闸/503 不得开放。
