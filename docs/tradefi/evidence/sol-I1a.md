# I1a 后端公开查询切片（未完成）

- 工作树 `Protocol-Bank-sol`，分支 `tradefi/sol`，基线 `e2214cd0`；已有未跟踪开发工作保留。
- 路由：GET `/api/tradefi/v1/strategies`、GET `/api/tradefi/v1/strategies/{id}`、GET `/api/tradefi/v1/leaders/{id}`。文件 `app/api/tradefi/v1/strategies/route.ts`、`app/api/tradefi/v1/strategies/[id]/route.ts`、`app/api/tradefi/v1/leaders/[id]/route.ts`、`lib/server/tradefi/discovery.ts`、`lib/server/tradefi/http.ts`；测试 `__tests__/tradefi/discovery.test.ts`。
- 独立环境：专用临时 PostgreSQL 容器绑定 `127.0.0.1:63279`，库 `i1a_http_test`；仅测试数据，导入 `scripts/tradefi-b1.sql`；Next 进程以隔离环境连接该库，监听 3101。未连接原有库。
- RED：两个发现契约测试对明确未实现函数失败，退出 1；来源缺失测试先失败（错误地返回 paper）后修复。
- GREEN：`pnpm exec jest __tests__/tradefi/discovery.test.ts --runInBand` 2 项通过；`pnpm exec tsc --noEmit --incremental false` 退出 0；对应文件 eslint 退出 0。
- 实际 HTTP：本地服务测试了列表、kind、q、risk、非法 limit、已发布详情、草稿详情、存在及不存在作者；状态分别 200、200、200、200、400、200、404、200、404，验证 envelope、列表数量和私有 404，命令退出 0。
- 无指标、作者公开档案或费率数据时返回 null/空曲线并注明 reason，不伪造记录；risk/minDays/maxDrawdown 过滤因为无指标暂不匹配。年龄、收益和回撤排序当前全部缺失，按 id 稳定排序。作者 displayName 和 verified 尚不可用。没有真实可核验的策略表现、作者元数据、游标跨过滤器绑定或完整消费端联调。
- 状态：基本查询 HTTP 验证 PASS；I1a 整体 FAIL / 未完成，缺少契约要求的数据及完整可用的风险筛选、排序、作者档案和前端配对；不得宣称 I1a 验收通过。
