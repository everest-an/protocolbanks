# Signal store 测试重复运行

- 基线 `e2214cd0`，工作树 `tradefi/sol`。初次命令 `pnpm exec jest --runInBand --silent __tests__/tradefi` 退出 1：`signal-store.test.ts:22` 插入固定来源主键，专用测试库保留上次运行的数据，导致 `tradefi_b1_signal_sources_pkey` 冲突。
- 修改 `__tests__/tradefi/signal-store.test.ts`：每次运行生成新的来源、策略、修订 ID；插入参数化；计数限定本次两个修订，避免把其他运行数据计入。未清理、覆盖或修改既有记录。测试仍依赖原有专用容器 `tradefi-signals-isolated-test`，不是每次启动全新数据库；每轮留下独立测试记录。
- 连续两次执行 `pnpm exec jest --runInBand --silent __tests__/tradefi`，每次退出 0：10 套件、38 项通过、3 项跳过。跳过项为 `strategy-store.test.ts` 中需要 `TRADEFI_B1_INTEGRATION=1` 的三个 PostgreSQL 集成测试；本次命令未运行它们。
- 随后单独执行 `TRADEFI_B1_INTEGRATION=1 pnpm exec jest __tests__/tradefi/strategy-store.test.ts --runInBand`，4 项通过、退出码 0，覆盖上述 3 个先前跳过项。
- 本记录只验证测试重复性，不能证明信号到跟随执行或账本闭环完成。
