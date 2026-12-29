# 本地模拟入口权限验证（未放行）

- 北京时间 23:33:47 开始，23:36:37 完成验证。只在新容器 `tradefi-priv-test-2334`（`postgres:16-alpine`，`--network none`，新库 `paper_priv`）执行；未连接共享库、真实用户、外网或 HTTP。
- 初始化依次加载 `scripts/paper-ledger-b3.sql`、`scripts/paper-fee-entry.sql`；`docs/tradefi/evidence/sol-permission-test-20261229.sql` 创建独立测试角色、模拟账户/报价/订单，并仅授予该角色 `paper_sim` schema USAGE 和 `paper_sim.record_fill(text,text,text,bigint)` EXECUTE。角色没有表权限或超级用户权限。
- 执行该测试退出 3：旧净额入口直接调用被拒（缺 schema USAGE），报价和订单费率 UPDATE 均被权限拒绝；但正常 `paper_sim.record_fill` 失败 `permission denied for table orders`。函数 `prosecdef=false`，以调用者权限执行，内部需锁行和更新多表。失败后另查确认模拟成交、旧账本成交、新分录均 0，账户 1000.000000、订单已成交 0：未发生部分写入。
- 在隔离库单独尝试 `GRANT USAGE ON SCHEMA paper_ledger TO paper_http_test`，直接调用旧 `paper_ledger.record_fill` 仍以 `permission denied for table accounts` 失败；catalog 同时显示旧函数默认 PUBLIC EXECUTE=true。由于本次多语句在一个事务中失败，该授权回滚。不能据此认为将来授予正常路径所需表权限仍会保护旧入口。
- 使用隔离库所有者作对照：同一笔部分成交的旧 `paper_ledger.accounts` 余额为 959992000 最小单位、BTC 40000；旧 `paper_ledger.fills.usdt_units=40008000` 是含手续费的净额；新 `paper_sim.fills` 记录 gross 40000000、fee 8000；新 journal 客户 -40008000、清算 +40000000、手续费收入 +8000，BTC 两方 ±40000。旧 ledger entries 同时记录客户 -40008000、paper_clearing +40008000。它们是同一笔客户现金流的两种表示；汇总两套客户分录会双计。当前代码未定义唯一权威账本或正式对账策略，不得把 fee journal 视为额外扣款。
- 所有者对照检查 fee journal=8000、两套成交各一条、逐资产平衡；相同成交 ID 异体冲突后余额与行数不变，DO 断言退出 0。此不是 HTTP 角色下的正常成交或并发权限验证。
- 结论：**现有设计不能证明 HTTP 应用只走受控入口**。最小授权下正常路径失败；直接授予表权限会引入旁路风险。需明确受限执行者、可信主体/报价权限、内部调用权限及独立权威账本，再制定权限设计和测试；本轮未扩权或修改脚本。旧草稿闸与 HTTP 503 保持关闭。
