# B1 策略存储局部证据

范围：独立 PostgreSQL 策略存储，不是 B1 全部交付。工作树 `Protocol-Bank-sol`，分支 `tradefi/sol`。没有连接其他数据库、读取 dotenv、部署、提交或推送。

## 测试先行

先新增 `__tests__/tradefi/strategy-store.test.ts` 中空主体拒绝用例，然后执行：

```sh
./node_modules/.bin/jest __tests__/tradefi/strategy-store.test.ts --runInBand --no-cache
```

退出码 1：模块 `../../lib/server/tradefi/strategy-store` 不存在，测试套件未运行；这是缺失模块的红灯，不是断言失败。其后新增实现；同一用例通过。集成用例在实现后追加，不声称其逐项经历红灯。

## 独立测试数据库

仅使用已有容器 `tradefi-sol-test-db`；为避免连接其原有数据库，在容器 `/tmp/tradefi-b1-isolated` 新建独立 PostgreSQL 16.16 集群，监听容器内部 `127.0.0.1:55432`、用户 `tradefi_b1`，再从模板创建专属 `tradefi_b1_strategies` 库。集群仅用于测试，使用 trust，不应在生产使用；不暴露宿主端口。初始化后仅对该库执行 `scripts/tradefi-b1.sql`，成功创建三张表和外键。使用 Docker exec 管道连接；测试不读连接字符串或 dotenv。数据库及测试数据保留在容器内，未清理。

复现（只在以上专属临时集群尚不存在时；该容器和 PostgreSQL 镜像须已存在）：

```sh
docker exec tradefi-sol-test-db sh -c 'test ! -e /tmp/tradefi-b1-isolated && mkdir /tmp/tradefi-b1-isolated && chown postgres:postgres /tmp/tradefi-b1-isolated && su postgres -s /bin/sh -c "initdb -D /tmp/tradefi-b1-isolated -U tradefi_b1 --auth=trust --no-instructions >/dev/null && pg_ctl -D /tmp/tradefi-b1-isolated -o '\''-p 55432 -h 127.0.0.1 -k /tmp'\'' -l /tmp/tradefi-b1-isolated/server.log start"'
docker exec tradefi-sol-test-db createdb -h /tmp -p 55432 -U tradefi_b1 -T template0 tradefi_b1_strategies
docker exec -i tradefi-sol-test-db psql -X -v ON_ERROR_STOP=1 -h /tmp -p 55432 -U tradefi_b1 -d tradefi_b1_strategies < scripts/tradefi-b1.sql
TRADEFI_B1_INTEGRATION=1 ./node_modules/.bin/jest __tests__/tradefi/strategy-store.test.ts --runInBand --no-cache
```

测试运行结果：退出码 0，1 suite、4 tests 通过；主会话以相同集成环境变量独立重跑，退出码 0、4 项通过。覆盖空主体、两作者来源归属及越权、未验证和撤销来源、同版本并发修订一成一冲突、旧版本及跨策略发布失败、两作者各自发布、已发布指针隔离、注入修订写入异常的事务回滚及参数化输入。集成测试仅在 `TRADEFI_B1_INTEGRATION=1` 时运行；它会在该专属库中写测试数据、创建测试触发器。曾遇到 Docker 流适配不满足 pg socket 接口导致失败，补齐接口后通过。

附加校验：

```sh
./node_modules/.bin/tsc --noEmit --strict --skipLibCheck --target ES2022 --module commonjs --moduleResolution node --esModuleInterop --types node,jest lib/server/tradefi/strategy-store.ts __tests__/tradefi/strategy-store.test.ts
./node_modules/.bin/eslint lib/server/tradefi/strategy-store.ts __tests__/tradefi/strategy-store.test.ts
```

两个命令退出码均为 0。

## 安全边界和未完成

主体必须由后端认证调用者传入；本模块不解析请求体、不验证会话，不提供 HTTP 路由。来源表仅应由可信管理流程写入；当前未实现来源核验和管理流程，也没有数据库角色/RLS 隔离，数据库凭据必须仅交给可信后端。状态写入事务锁定策略行并检查 `expectedVersion`；发布再次检查来源并锁定来源行。修订不更改已发布指针。没有实现公开读取、HTTP 幂等、CSRF、信号入口、作者服务凭证或跟随迁移。没有验证旧库升级，也没有对既有会话/钱包/策略接线；不可将此独立 schema 直接视为现有迁移的替代或生产就绪。完整 B1 未完成。
