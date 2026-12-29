# Sol B1 进度与证据（未完成）

- 工作树 `/Users/aricredemption/Projects/Protocol-Bank-sol`，分支 `tradefi/sol`，HEAD `e2214cd0b680f6af78908e89c56476e3f9fd3a0a`。已有未跟踪的 TradeFi 文档、计算模块和测试均保留；执行过程中还观察到未跟踪的 `contracts/contracts/tradefi/` 和 `contracts/test/LocalSettlement.test.ts`，未修改这些文件。
- 已阅读 API、PRD、GPT-SOL、商业计划与 SETTLEMENT，以及会话、认证、CSRF、Prisma 和现有策略入口。既有 `requireAuth` 存在环境变量启用的非可信头回退；不得将其直接当成始终可信的主体。`verifySession` 从认证会话及嵌入钱包解析身份；既有 CSRF 校验要求 header 与 cookie 匹配。旧 `StrategyRevision` 是账户配置修订，与本文发布版本并非同一语义。现有 Prisma 历史仅有两个增量迁移，无法直接假设为空库基线；参见 `sol-0B.md` 的实测。
- 独立库：在既有 `tradefi-sol-test-db` 容器中创建 `tradefi_sol_b1_isolated_202612`，`docker inspect ... --format '{{.State.Status}} {{.HostConfig.NetworkMode}}'` 返回 `running none`；`createdb -U postgres tradefi_sol_b1_isolated_202612` 退出 0；查询 public 表数为 0。未重置、删除或写入其他数据库。该库仅建立，未初始化 schema，未验证升级；没有脱敏旧库副本，不能宣称升级通过。
- 本次修改：`app/api/tradefi/v1/events/route.ts`，`__tests__/tradefi/b1-events.test.ts`，本记录。事件路由始终返回 403 `CONSENT_REQUIRED`、不读取或记录请求体；在服务端同意记录尚未接入时保持采集关闭。它不是已接入的遥测功能。
- TDD：首次从错误工作目录执行 Jest，退出 1、未找到测试；改在目标工作树运行时先报路由模块缺失。调整测试显式断言入口文件存在后，运行 `pnpm exec jest __tests__/tradefi/b1-events.test.ts --runInBand` 退出 1，预期 true、实际 false；新增拒绝路由后同命令退出 0，1 项通过。该测试仅验证请求体声称同意仍被拒绝，不证明事件采集或数据库持久化。
- **B1 总体：未完成 / 未验收。** 策略发现与详情、创建/修订/发布、可信主体与 CSRF 接线、作者与信号来源授权、信号服务凭证、幂等/并发/版本/用户隔离、数据库 migration、真实数据库行为与 API 集成测试均未实现或未验证。既有 0B 空库初始化及旧库升级也未通过。未提交、推送、部署或访问测试网/真实资金。
- 下一步：核实可复现的全库基线和脱敏旧库副本；设计 B1 独立迁移与受控来源授权，按正反例先失败再实现，使用上述专用库做空库及升级测试，并覆盖真实会话、CSRF、重试冲突、并发序列及跨用户隔离；随后记录实际请求与退出码。不得把当前关闭事件入口当作 B1 完成。
