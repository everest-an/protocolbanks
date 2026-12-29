# Paper execution：未完成，禁止接入

**状态：阻塞，不可用于 HTTP、生产或真实资金。** `scripts/tradefi-paper-execution.sql` 在事务开始后主动抛出 `PAPER_EXECUTION_UNSAFE_DRAFT`，只保留未通过验收的草稿供审阅；迁移不会成功安装。测试 SQL 也未达到验收标准。

## 实测证据

- 已阅读 `docs/tradefi/API.md`、`scripts/tradefi-budget.sql`、`scripts/tradefi-follows.sql`、`scripts/paper-ledger-b3.sql`、`scripts/tradefi-signals.sql` 和 `lib/server/tradefi/signal-store.ts`。
- RED：先写 `__tests__/tradefi/paper-execution.test.sql`，通过本地 Docker 容器 `tradefi-sol-test-db` 的 PostgreSQL 16.16 执行，退出码 3，报 `PAPER_EXECUTION_CONTRACT_MISSING: bind_follow required`。该红灯在容器的 `postgres` 库执行，只做存在性查询、未写入；不是用户要求的新建隔离库，故不满足严格的隔离库红灯要求。
- 随后新建隔离测试库 `tradefi_paper_execution_20261229`、`tradefi_paper_exec_verify_1`，加载预算、跟随、现有 ledger 和草稿迁移并初始化测试数据。最后一次运行在固定盈利回放中得到 1009.958000，复式分录按币种总和为零，同一订单和成交的重复调用未增加成交记录；之后因测试把 0.00040000 设置成订单全部数量而在 partial 状态断言失败（退出码 3）。测试已修正该数量但尚未复跑。以上结果发生在加入迁移阻断之前，不证明当前草稿可用。
- 没有验证 989.962000 亏损回放、真正的并发预算竞争及等待、完整权限隔离、失败原子性，也没有最终绿色复验。测试文件中的并发注释不是并发测试；不得作为并发通过的证据。

## 关键不足，须在重新开启迁移前解决

1. 现有 `tradefi_budget.accounts.cash` / 预留预算与 `paper_ledger.accounts` 的成交后余额没有原子对账，初始账户绑定也未证明资金来源或防止不当重复初始化。不得以现有预算视图判断成交后可用资金。
2. 订单预算处理没有正确区分买卖、持仓占用、已成交成本、费用和未决余量；并发买单和多个 follow 的预算/现金保护未得到验证。
3. 成交输入由调用方提供名义金额和费用，未校验价格、数量、滑点及 `floor(gross * fee_bps / 10000)`；草稿允许输入与价格不符的金额或费用。
4. 成交费用与原 ledger 合并到净额，`fee_ledger` 不是逐币种完整独立复式分录；虽然现有 ledger 的客户/清算分录自身平衡，不能据此声称费用收入可被复式审计。
5. 订单没有验证 signal-store 中实际接受的信号、版本、时间、序列及跟随状态；不具备 API 中目标仓位计算、限额、损失限制、撤单、迟到成交和完整状态机。
6. `tradefi.subject` 只能由可信服务设置；原有 `paper_ledger` 不含权限防护，草稿也未完成角色、RLS、表和函数权限的端到端安全验证。不能把数据库凭据交给用户，也不能基于草稿对外开放写入。
7. 测试目前依赖预先初始化的固定测试数据，不能直接在空库无准备地独立执行；应重写为可重现的隔离测试并补充针对性红灯，包括真实双连接并发和每个成交、每个币种的平衡。

未修改其他工作区文件，未访问外网、未触发真实交易、未提交或推送。数据库中保留上述测试库；不要把它们当生产数据库使用。
