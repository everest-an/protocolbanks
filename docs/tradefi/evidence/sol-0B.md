# Sol 0B 基线审计（进行中）

- 负责人：Sol；工作树：`Protocol-Bank-sol`；分支：`tradefi/sol`；基线：`e2214cd0`。
- 初始差异：`docs/TRADEFI-BUSINESS-PLAN.md` 和 `docs/tradefi/` 未跟踪；均保留。五份指定合同逐字读取，SHA-256 对照原树均一致：商业计划 `54fc8ff0841e30e597ad1ce13533e11bd9b4c68b940b27f339faaf296e2bf677`，PRD `5096841f0e5fbc7cf8d607eb78538e353e41d050f901b794cb7a9bcf725eb460`，API `5e625d7e363749a3b8a46aabe6f42702e57fd2025d111b0e5da8a469cec5b0b3`，SETTLEMENT `609ad416eac4c4777837a4dff89fb5752c9c3ef5bc3901c2f77aeaab529c1b77`，GPT-SOL `9eed832aaab06588f8d912462943930c7ae6a76b6c3445b15135e5c59d26f240`。
- 现状：现有 Prisma 迁移包含增量脚本，不能假定空库可直接重建；`prisma.config.ts` 的 CLI URL 优先级与运行时不同。现有 `lib/middleware/api-auth.ts` 具备可验证凭证，但存在可通过环境变量启用的开发用不安全头认证；TradeFi 不应使用该回退。`lib/security/security-middleware.ts` 的 CSRF 包装器需要路由显式接入。旧交易状态存在数据库失败后共享文件回退，不可直接作为隔离账本。
- 正例及反例：`pnpm exec jest __tests__/api/api-auth.middleware.test.ts --runInBand` 退出码 0，11 项通过，覆盖伪造地址头、合法凭证及身份不匹配；它并不验证 TradeFi API。
- 完整 Jest 基线：`pnpm exec jest --runInBand` 退出码 0，121 个套件、1541 项测试通过；日志 `sol-baseline-jest.log`。
- 独立库：本机 `initdb` 报缺少 `postgres` 服务端，退出码 1；随后启动容器 `tradefi-sol-test-db`，镜像 `postgres:16-alpine`，`--network none`，数据库 `tradefi_sol_test`。容器启动命令退出码 0；`pg_isready` 退出码 0，查询确认数据库 `tradefi_sol_test` 的 public 表数为 0；在空库单事务执行 `prisma/migrations/20261125160000_agent_budget_units/migration.sql` 退出码 3，报 `relation "agent_budgets" does not exist`，验证了该增量迁移依赖既有基线；完整空库初始化和旧库升级尚未验证。未连接或重置其他数据库。
- 合约：`npm ci --ignore-scripts --no-audit --no-fund` 退出码 0。首次 `hardhat test --no-compile` 因尚无构建产物失败（退出码 9）；随后 `env -i PATH="$PATH" HOME="$HOME" ./node_modules/.bin/hardhat test` 编译成功、60 项通过、退出码 0。仅本地测试，未部署、未调用测试网。
- 后续分项详见 `sol-0B-db.md`：当前 Prisma schema 导出的 DDL 在隔离空库创建 114 表，但成功调用存在配置加载边界偏差；历史 001–004 加 017 可执行，候选历史序列和 017 到现有增量迁移存在不兼容；旧版脱敏库升级缺副本，BLOCKED。空库结果不能冒充升级。
- 状态：0B 审计发现已记录；数据库升级验收局部 BLOCKED，不阻断独立开发。B1、B2、B3、C1 均有本地切片但整体未完成，详见各自证据；B4 未验收；C2 BLOCKED，缺少独立测试网授权。
- 下一步：继续实现并实测各阶段，独立验证脱敏旧库升级；不得以本记录代替模块验收或独立审核。
