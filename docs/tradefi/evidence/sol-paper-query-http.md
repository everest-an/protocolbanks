# 模拟交易查询入口：未就绪保护

- 基线 `e2214cd0`，后端工作树 `tradefi/sol`；只用独立模拟 PostgreSQL 与本地 3101 服务。
- 入口：`GET /api/tradefi/v1/portfolio`、`/orders`、`/fills`、`/ledger`；实现为 `lib/server/tradefi/paper-query-http.ts` 和四个对应 `route.ts`，测试 `__tests__/tradefi/paper-query-http.test.ts`。
- RED：测试最初因为四个路由尚不存在而无法加载、退出 1；不是逐项断言红灯。GREEN：`pnpm exec jest __tests__/tradefi/paper-query-http.test.ts --runInBand` 8 项通过，相关 ESLint 退出 0。
- 本地 HTTP：匿名和两位虚构测试用户逐一访问四个路径；匿名均 401 `UNAUTHENTICATED`，两位用户均 503 `SIMULATION_UNAVAILABLE`，校验命令退出 0。
- 这些是故意关闭的入口，不读取数据库、不返回真实持仓或成交；不代表用户数据隔离、成功响应、账本计算或端到端已验证。等待成交和账本实现完成后接入并复验，期间保留 503。I1b 整体未通过。
