# 模拟成交对账查询：隔离验收

- 北京时间 2026-12-29 23:39:11 开始，23:42:43 完成。只在 network-none 临时容器 `tradefi-priv-test-2334` 内新建数据库；未修改数据库角色、真实权限、HTTP 或旧草稿保护。
- 数据库结构 `scripts/paper-reconciliation.sql` 新增两个只读视图。`paper_sim.reconciliation_balances` 的客户余额仅来自 `paper_ledger.accounts`；`paper_sim.reconciliation` 以旧 `paper_ledger.fills.id = paper_sim.fills.ledger_fill_id` 为锚，一条旧成交只输出一行，金额和费用拆分取对应的新 `paper_sim.journal`。两套客户分录不得相加。
- 范围：所有旧 ledger fills 都参与核对；没有新映射的旧记录明确标 `UNMAPPED`，其金额不进入新 journal 明细。映射多于一条标 `DUPLICATE_MAPPING`，映射金额、数量、报价、费率或 journal 不平标 `AMOUNT_MISMATCH`；仅 `OK` 是可用于新模拟成交明细的对齐记录。余额仍包含未映射旧交易，因此不能把 `OK` 明细之和假定为余额全量变动。
- RED：新库 `reconciliation_red_2339` 加载账本及模拟成交后运行早期测试，退出 3，`RECONCILIATION_VIEW_MISSING`。
- GREEN：新库 `reconciliation_final_2342` 依次执行 `scripts/paper-ledger-b3.sql`、`scripts/paper-fee-entry.sql`、`scripts/paper-reconciliation.sql` 和 `docs/tradefi/evidence/sol-reconciliation-test.sql`，全部 `psql -X -q -v ON_ERROR_STOP=1` 退出 0。正例 1000−40.008=959.992，单笔新 journal 客户 -40008000、费用 8000；旧成交无新映射返回 `UNMAPPED`；临时篡改费用分录返回 `AMOUNT_MISMATCH`；正常唯一约束拒绝重复映射。
- 重复映射检测：仅在该专用测试数据库的显式事务内临时移除唯一约束，插入第二个映射，断言视图 `DUPLICATE_MAPPING` 且只返回一条旧成交；随后 ROLLBACK 恢复约束和数据。这是故障注入，未涉及共享数据库。
- 局限：该视图不是用户隔离接口，没有权限策略、HTTP 或分页，不是生产数据库迁移；未验证并发一致性快照、缺少旧账本分录/余额完整重建、映射引用被人为破坏的孤儿新记录。运行时缺失数据不可当成零，也不得把视图当作 I1b 或整体验收通过。
- 复现：新建专用 PostgreSQL 空库，按上述四份 SQL 顺序执行；不得在已有库直接运行测试 SQL，因为测试会写入模拟记录并在事务中临时修改约束。
