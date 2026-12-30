# TradeFi Sol 0B 数据库基线验证

时间：2026-12-29 UTC。目标工作树：`/Users/aricredemption/Projects/Protocol-Bank-sol`。本记录只覆盖数据库基线，不代表 TradeFi 功能、安全或生产就绪验收。

## 隔离范围及注意事项

- `docker inspect tradefi-sol-test-db --format '{{json .Config.Image}} {{json .HostConfig.NetworkMode}} {{json .State.Status}} {{json .Mounts}}'` 退出码 0：镜像 `postgres:16-alpine`，`network=none`，状态 `running`，数据库目录为 Docker volume。端口检查结果为空 `{}`。连接均使用容器内 Unix socket，显式指定 `-U postgres -d <数据库>`。
- 仅连接用户指定容器内 `tradefi_sol_test` 及本次新建的 `tradefi_sol_0b_hist`、`tradefi_sol_0b_prisma`、`tradefi_sol_0b_017`、`tradefi_sol_0b_history2`、`tradefi_sol_0b_prisma2`；未连接其他数据库。未删除数据库、容器、volume 或执行破坏性重置；上述新库及 `/tmp/tradefi-sol-0b*` 临时文件保留。测试 SQL 自身含 DROP POLICY/TRIGGER，但只在全新隔离测试库中执行，不是重置。
- **重要限制／偏差**：第一次成功的 Prisma diff 从默认工作目录运行，输出 `Loaded Prisma config from prisma.config.ts.`；目标仓库 `prisma.config.ts` 包含 `import "dotenv/config"`。因此不能证明该次调用没有尝试加载默认工作目录下的 `.env`。没有主动打开、显示或使用真实凭证；该次命令只从 schema 生成 SQL，实际数据库连接仅由随后显式指定目标的 `docker exec ... psql` 完成。后续在 `/tmp`、清空继承环境重新运行时未加载该配置，但结果不稳定且未成功重建（见 A）。故 A 的成功结果有此操作边界偏差，不应宣称整个过程完全未触及 `.env`。
- 新库通过以下命令逐一创建，均退出码 0，`DB` 分别为上述五个 `tradefi_sol_0b_*` 名称：

```sh
docker exec tradefi-sol-test-db psql -U postgres -d tradefi_sol_test -v ON_ERROR_STOP=1 -c "CREATE DATABASE ${DB};"
```

创建前，`docker exec tradefi-sol-test-db psql -U postgres -d tradefi_sol_test -Atqc "SELECT current_database(), current_user; SELECT count(*) FROM pg_catalog.pg_tables WHERE schemaname='public';"` 退出码 0，输出 `tradefi_sol_test|postgres` 和 `0`。

## A. 当前 Prisma schema 的空库初始化

**结果：schema 推导 SQL 在空库执行成功；有上述配置加载偏差；不是 Prisma 迁移历史部署验证。**

首次尝试在新库 `tradefi_sol_0b_hist` 创建后，于临时目录运行：

```sh
cp "$ROOT/prisma/schema.prisma" "$TMP/schema.prisma"
(cd "$TMP" && env -i PATH="$PATH" HOME="$HOME" "$ROOT/node_modules/.bin/prisma" migrate diff --from-empty --to-schema-datamodel schema.prisma --script > prisma-schema.sql 2>prisma-diff.err)
```

其中 `ROOT=/Users/aricredemption/Projects/Protocol-Bank-sol`，`TMP=/tmp/tradefi-sol-0b.deGH5z`。diff 退出码 **1**：Prisma 7 已移除 `--to-schema-datamodel`，提示改用 `--to-schema`；因此未执行 A 的 apply（测试脚本内部标记 99，不是进程退出码）。

修正后实际执行：

```sh
ROOT="/Users/aricredemption/Projects/Protocol-Bank-sol"
TMP="/tmp/tradefi-sol-0b-final.sIMC2I"
env -i PATH="$PATH" HOME="$HOME" "$ROOT/node_modules/.bin/prisma" migrate diff --from-empty --to-schema "$ROOT/prisma/schema.prisma" --script >"$TMP/A-prisma.sql" 2>"$TMP/A-prisma.err"
docker exec -i tradefi-sol-test-db psql -U postgres -d tradefi_sol_0b_prisma -v ON_ERROR_STOP=1 <"$TMP/A-prisma.sql" >"$TMP/A-apply.out" 2>&1
docker exec tradefi-sol-test-db psql -U postgres -d tradefi_sol_0b_prisma -Atqc "SELECT current_database(); SELECT count(*) FROM pg_catalog.pg_tables WHERE schemaname='public'; SELECT count(*) FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r';"
```

三个命令退出码依次 **0、0、0**；输出库名 `tradefi_sol_0b_prisma`，public 表数 **114**，普通表数 **114**。这是 Prisma 模型生成的 DDL，并不证明数据库策略、函数、触发器或历史 SQL 已安装，也不是 `prisma migrate deploy`。

为避免默认工作目录配置，另在 `/tmp` 执行同一 diff 并使用新库：

```sh
(cd /tmp && env -i PATH="$PATH" HOME="$HOME" "$ROOT/node_modules/.bin/prisma" migrate diff --from-empty --to-schema "$ROOT/prisma/schema.prisma" --script >/tmp/tradefi-sol-0b-prisma2.sql 2>/tmp/tradefi-sol-0b-prisma2.err)
docker exec -i tradefi-sol-test-db psql -U postgres -d tradefi_sol_0b_prisma2 -v ON_ERROR_STOP=1 </tmp/tradefi-sol-0b-prisma2.sql >/tmp/tradefi-sol-0b-apply2.out 2>&1
docker exec tradefi-sol-test-db psql -U postgres -d tradefi_sol_0b_prisma2 -Atqc "SELECT current_database(); SELECT count(*) FROM pg_catalog.pg_tables WHERE schemaname='public';"
```

依次退出 **0、0、0**，但生成 SQL **0 字节**、库内表数 **0**，所以不能算成功；再次直接运行同一 diff 退出 **1**，输出 `Error in Schema engine:`。未确定其原因。空 SQL 被 psql 接受的退出码不代表初始化成功。

## B. 017 前置与历史 SQL 路径

**结果：选定的 001–004 后执行 017 成功；完整编号历史路径在 005 中断；017 与现有两条 Prisma 增量迁移均不兼容。**

在全新 `tradefi_sol_0b_017` 中按如下顺序逐条执行，每次以 `ON_ERROR_STOP` 停止 SQL 错误（非单事务）：

```sh
ROOT="/Users/aricredemption/Projects/Protocol-Bank-sol"
for f in "$ROOT/scripts/001_create_tables.sql" "$ROOT/scripts/002_acquiring_basic_tables.sql" "$ROOT/scripts/002_enable_rls.sql" "$ROOT/scripts/003_add_tags_column.sql" "$ROOT/scripts/004_fix_rls_policies.sql" "$ROOT/scripts/017_create_agent_tables.sql"; do
  docker exec -i tradefi-sol-test-db psql -U postgres -d tradefi_sol_0b_017 -v ON_ERROR_STOP=1 <"$f"
done
```

每个 `docker exec` 退出码均 **0**。查询：

```sh
docker exec tradefi-sol-test-db psql -U postgres -d tradefi_sol_0b_017 -Atqc "SELECT current_database(); SELECT count(*) FROM pg_catalog.pg_tables WHERE schemaname='public'; SELECT to_regclass('public.agents'), to_regclass('public.agent_budgets'), to_regclass('public.payment_proposals'), to_regclass('public.agent_webhook_deliveries'), to_regclass('public.agent_activities');"
```

退出码 **0**，表数 **13**，五个 agent 表均存在。该试验不是完整 001–017 序列，也不证明 RLS 在非 owner 用户下正确执行。

另在新库 `tradefi_sol_0b_history2` 按编号文件名字典序（选取 001–017，包含 `005-auth-tables.sql`）执行，命令形式：

```sh
docker exec -i tradefi-sol-test-db psql -U postgres -d tradefi_sol_0b_history2 -v ON_ERROR_STOP=1 < "$ROOT/scripts/<filename>"
```

执行顺序及退出码：`001_create_tables.sql` **0**；`002_acquiring_basic_tables.sql` **0**；`002_enable_rls.sql` **0**；`003_add_tags_column.sql` **0**；`004_fix_rls_policies.sql` **0**；`005-auth-tables.sql` **3**，错误 `schema "auth" does not exist`，出现在 `auth.uid()` 策略；随即停止，没有执行后续编号脚本。该文件非单事务，失败之前部分 DDL 已生效，最后 public 表数为 **9**（查询退出码 0）。这只证明此候选顺序在普通 PostgreSQL 环境失败，不证明仓库规定了此唯一顺序；未模拟 Supabase auth。

同样的早期历史路径在另一个新库 `tradefi_sol_0b_hist` 得到 001–004 均 **0**、005 **3** 的一致结果。

在执行成功的 `tradefi_sol_0b_017` 上，分别尝试现有 Prisma 增量迁移；每条单事务、遇错停止，以保证试验失败不留下部分迁移：

```sh
for f in "$ROOT/prisma/migrations/20260309_add_user_virtual_cards/migration.sql" "$ROOT/prisma/migrations/20261125160000_agent_budget_units/migration.sql"; do
  docker exec -i tradefi-sol-test-db psql -U postgres -d tradefi_sol_0b_017 -v ON_ERROR_STOP=1 --single-transaction < "$f"
done
```

- `20260309_add_user_virtual_cards`：退出 **3**，`agent_virtual_cards_agent_id_fkey` 的 `agent_id` 为 `text`，而 `agents.id` 为 `uuid`，无法建立外键。
- `20261125160000_agent_budget_units`：退出 **3**，`agent_budgets.remaining_amount` 不存在；前面三条 `ALTER TABLE` 因单事务失败而回滚。

这些是针对 **017 SQL 基线** 的兼容性反例，不是对真实旧库升级的结论。

## C. 授权脱敏旧库升级及保留验证

**BLOCKED**：未提供明确可用且授权的脱敏旧版数据库副本。仓库内仅按文件名、排除 `node_modules` 搜索候选，没有访问任何未授权数据库或读取备份内容：

```sh
find "$ROOT" -maxdepth 4 -type f \( -iname '*.dump' -o -iname '*.backup' -o -iname '*snapshot*' -o -iname '*sanitized*' -o -iname '*redacted*' \) -not -path '*/node_modules/*' -print
```

退出码 **0**，唯一结果是应用脚本 `scripts/paper-watchlist-snapshot.ts`，不是经授权的脱敏旧库副本。未执行旧库迁移、行数核对或数据保留验证；不可将空库/合成测试冒充真实升级证明。

## 综合结论

0B 数据库基线 **未通过完整验收**：A 证明了模型 DDL 可在隔离空库建立 114 个表，但成功调用有配置加载边界偏差，干净重跑仍未成功；B 的候选完整历史路径及 017 到当前增量迁移路径均有明确阻塞；C 缺少授权脱敏副本。需要提供明确的历史初始化顺序及其环境前置、协调 UUID/TEXT 和缺失列、提供授权脱敏副本，并在完全不加载项目环境配置的条件下重新验证。
