# 2026-12-29 漏费修复验收结果

- 北京时间 23:05:22 开始，23:06:32 完成。本轮只验证漏费修复前提，没有解除成交草稿安全闸或 503。
- 目标：拒绝调用方自报净额；按可信成交价、成交数量和锁定费率逐笔计算 `floor(priceUnits * btcUnits * feeBps / 10000)`；正确费用 0.008000 仅记一次；漏费和异体回调不产生部分写入。
- RED：在新建隔离库 `tradefi_fee_trust_2305_20261229`（容器 `tradefi-sol-test-db`，network none）执行 `scripts/paper-ledger-b3.sql` 后运行 `sol-fee-trust-red.sql`，退出码 3，报 `TRUSTED_FILL_PRICE_MISSING: cannot independently validate fee`。随后查询 `paper_ledger.accounts=0`、`paper_ledger.fills=0`，确认失败断言没有写入。
- 根因：`paper_ledger.fills` 只有调用方传入的 `btc_units`、`usdt_units`，没有可信 `price_units` 或锁定 `fee_bps`；`paper_ledger.record_fill` 直接接受 `p_usdt`，无法独立判断应收手续费。`tradefi_b1_signals` 也只有目标仓位与时间，没有成交价；`tradefi-paper-execution.sql` 是不安装的安全草稿，不能作为数据源。
- 结论：本轮不能安全实现修复；缺口是可信成交记录/适配器提供成交价、数量和锁定费率，以及独立费用分录的正式数据模型。不能用自报净额、假费率或模拟常量填补。漏费反例保持有效，`POST /follows`、portfolio/orders/fills/ledger 503 和 `PAPER_EXECUTION_UNSAFE_DRAFT` 保持不变。
- 未改共享库、原有测试库、前端或外部网络；未提交推送。