# I1b 跟随接口进度（未验收）

- 基线 `e2214cd0`，工作树 `tradefi/sol`。仅独立本地 PostgreSQL 容器和端口 3101，虚构测试身份，无真实资金。原有工作保留，未提交推送部署。
- 新增：`scripts/tradefi-follows.sql`、`lib/server/tradefi/follows.ts`、`lib/server/tradefi/follow-http.ts`、`app/api/tradefi/v1/follows/route.ts`、`app/api/tradefi/v1/follows/preview/route.ts`、`app/api/tradefi/v1/follows/[id]/route.ts`、`__tests__/tradefi/follows.test.ts`。
- RED：`pnpm exec jest __tests__/tradefi/follows.test.ts --runInBand` 未实现时 2 个行为失败、1 个反例因抛错而通过；后续 3 项通过。全项目 `pnpm exec tsc --noEmit --incremental false` 和相关 ESLint 退出 0。
- 本地临时库使用 B1、budget 和新增 follows SQL，含两名虚构用户的真实现有 session 记录。HTTP 预览和确认曾成功：预览 200、确认 200（随后修正为创建 201）、同键同体返回相同 follow ID、同键异体 409、同一 preview 换键 409；超预算预览 422；用户 B 读取用户 A 的详情 404，列表各自隔离。首次跨用户验证因测试 Cookie 拼接错误返回 401，修正测试 Cookie 后得到预期 404。
- 核验数据库使用测试超级用户，不能证明非特权数据库角色/RLS；账户主体来自 `verifySession` 而不是请求体，写操作检查现有 CSRF 双提交。
- 信号、成交、账本与跟随未接通，不能返回可实际工作的 active 跟随。为避免误导，最终 `POST /follows` 强制返回 503 `SIMULATION_UNAVAILABLE`；当前实测 503。此前确认成功仅证明独立预算实验路径，不代表最终接口可用。`GET` 只会读取本地库已有测试记录；`POST /follows/preview` 可预览但确认关闭。
- 新增 `__tests__/tradefi/follow-http.test.ts`：认证缺失 401、CSRF 不匹配 403、未接通成交时确认 503，运行 3 项通过；这些是路由级隔离测试，不是完整 HTTP 集成。预览/确认并发的完整覆盖、渠道归因、详情分页、状态动作、业务去重及成交后账本未完成。请求幂等只保存业务 data，不保证响应 envelope 原样。绝不能作为 I1b PASS 或前端完整联调验收。
- 复现：启动隔离测试库并应用 `scripts/tradefi-b1.sql`、`scripts/tradefi-budget.sql`、`scripts/tradefi-follows.sql`，创建现有会话所需认证表与虚构 session 并注入隔离 `DATABASE_URL`/`DIRECT_DATABASE_URL`，随后 `pnpm exec next dev --port 3101`；使用 `pb_session`、`__csrf` 和匹配 `x-csrf-token` 发 HTTP 请求。当前测试 cookie 不记录于文件。
