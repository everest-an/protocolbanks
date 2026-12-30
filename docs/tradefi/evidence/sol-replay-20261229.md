# 2026-12-29 模拟账本回放

- 北京时间 22:48:57 开始；22:49:55 前复现旧测试现场；22:51:48 完成独立账本回放。
- 部分成交错误：只读查询隔离库 `tradefi_paper_exec_verify_1` 中 `order-partial`，原订单目标 `40000`、累计成交 `40000`、状态 `filled`。原测试期望 `partial` 与订单数据矛盾；未修改旧库。
- 新建隔离库 `tradefi_replay_2249_20261229`，容器 `tradefi-sol-test-db` 为 network none。执行 `scripts/paper-ledger-b3.sql` 与同目录 `sol-paper-execution-replay-20261229.sql`，两个 psql 命令退出 0。盈利余额 `1009.958000`、亏损 `989.962000`、部分成交持仓 `0.00040000` 且余额 `959.992000`；重复回调后成交只有一条；逐 fill、逐币种分录求和为零。
- 独立复算：1000−100−0.020000+110−0.022000=1009.958000；1000−100−0.020000+90−0.018000=989.962000；1000−40−0.008000=959.992000。
- 范围：测试将费用并入净现金输入，账本本身不独立核算价格和手续费，未验证订单状态、信号、预算联动、费用分录、并发或 HTTP。现有成交草稿仍在事务内主动抛 `PAPER_EXECUTION_UNSAFE_DRAFT`；未移除安全闸，也未开放任何 503。测试不得表述为完整成交链路 PASS。
- 复现：在新建专用空库中，依次以 `psql -X -v ON_ERROR_STOP=1` 执行 `scripts/paper-ledger-b3.sql` 和本目录 `sol-paper-execution-replay-20261229.sql`；不要在已有库重跑初始化。未使用真实资金或外网。
- 北京时间 22:58:19 续接，23:00:32 完成费用与部分成交反例。新建 network-none 容器内隔离库 `tradefi_fee_partial_2259_20261229`，依次执行 `scripts/paper-ledger-b3.sql` 和本目录 `sol-fee-partial-counterexample.sql`，均退出 0。两次部分成交分别为 40000、60000 BTC 最小单位，净现金分别 40008000、60012000 USDT 最小单位；重复相同回调未增加记录，异体回调抛唯一冲突，逐笔逐币种分录平衡。
- 将重放扩展为连续 10 次同体回调并检查余额、成交数与持仓不变，同时验证异体冲突后状态不变；在新库 `tradefi_fee_partial_2302_20261229` 重新运行 SQL，退出 0。随后在新库 `tradefi_fee_partial_2303_20261229` 加入不同 owner 的记账拒绝及状态不变断言，整套 SQL 再次退出 0；此仅验证函数参数边界，不代表数据库角色/RLS 防护。
- 明确反例：第三次 40000 BTC 最小单位买单，如果成交价 100000、费率 2 bps，应收 8000 USDT 最小单位手续费；旧 ledger 仅接受净现金，无法验证价格或费率，输入 40000000（漏收手续费）仍被接受且逐币种平衡。此条是发现缺陷，不是手续费独立核算通过。
- 单元测试 `pnpm exec jest __tests__/tradefi/calculations.test.ts __tests__/tradefi/order-state.test.ts --runInBand` 退出 0、8 项通过；新增取整对照表明逐笔向下取整与先汇总可能不同。数据库中尚无订单状态或费用独立入账验证。
- 北京时间 23:01:31：在新库 `tradefi_gate_check_2301_20261229` 执行 `scripts/tradefi-paper-execution.sql`，退出 3，报 `PAPER_EXECUTION_UNSAFE_DRAFT`；随后只读查询确认 `tradefi_execution` schema 未安装。503 入口未改动。

