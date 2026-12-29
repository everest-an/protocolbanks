# B2 模拟预算预留数据库切片证据

范围：仅实现独立 paper 数据库中的一次性账户种子、用户归属、策略级预算预留、组合预算视图与并发预算闸门。依据 `docs/tradefi/API.md`：模拟现货、USDT 六位金额、创建时原子隔离、`availableCash=cash-reservedCash`、固定策略版本/名称快照、预算不足拒绝。该文件不宣称 B2 完成。

安全边界：服务端必须从已验证会话设置 `tradefi.subject`，不能信任请求体用户；函数为 `SECURITY DEFINER` 且固定 `search_path`，表启用并强制 RLS。测试仅使用容器 `tradefi-sol-test-db`，未连接前端或生产数据库，未读取密钥，未进行外网交易。数据库测试库：`tradefi_budget_20261229_125900_e7f84cd5`（PostgreSQL 16.16，唯一新建库；没有重置旧库）。

## TDD 证据

- RED：在新库直接执行 `__tests__/tradefi/budget.test.sql`，退出码 3，明确报错 `BUDGET_CONTRACT_MISSING: atomic reservation function required`。
- GREEN：加载 `scripts/tradefi-budget.sql` 后重新执行同一测试，退出码 0。输出包括：`PASS unit: two strategies, two users, exact precision, rejection rollback, one-time identity, RLS`。
- 并发测试输出：`PASS concurrency: observed Lock wait; 700 accepted, 600 rejected; cash=1000 reserved=700 available=300`。两个独立 dblink 会话确实观察到锁等待；同一用户预算总额没有超出 1000。
- 单用户两个策略：Alice 预留 400 + 600，`reservedCash=1000`、`availableCash=0`；第三笔超预算被拒绝，失败事务不泄漏预留。
- 两用户隔离：Bob 初始 500，Alice 的跟随和余额未被 Bob 的会话读取；Bob 可独立预留 250。
- 固定状态/身份：重复 follow id 返回唯一冲突；账户初始化是插入一次，重复初始化不补款；未认证 subject 被拒绝。
- 最后复核：当前库仅保留并发场景的 `race-first` 700 预算（测试前半段显式回滚）；`unfinished_test_sessions=0`。
- 独立复跑：新建隔离库 `tradefi_budget_verify_1229`，分别执行本 SQL 和测试 SQL，均退出码 0；观察到锁等待与相同的 700 成功、600 拒绝结果。

## 新增文件

- `/Users/aricredemption/Projects/Protocol-Bank-sol/scripts/tradefi-budget.sql`
- `/Users/aricredemption/Projects/Protocol-Bank-sol/__tests__/tradefi/budget.test.sql`
- `/Users/aricredemption/Projects/Protocol-Bank-sol/docs/tradefi/evidence/sol-budget.md`

## 未实现项

本切片未实现 HTTP API/session 接入、预览/确认幂等键、expectedVersion 状态动作、订单/成交/费用及固定回放、暂停/恢复/停止、预算释放或成交后对账、策略发布来源校验、结算/分账、通知和生产部署。为避免错误释放，暂停/停止状态目前仍保留预算；没有可用于业务的 release 路径。RLS policy 允许读取，生产接入前仍需由部署方按实际数据库角色收紧 bootstrap 写权限并完成 API 授权审查。
