# Phase 0 交接记录 — Protocol Banks TradeFi 前端基线与契约映射

- **步骤**：Phase 0（基线核查与契约映射）
- **负责人**：Gemini（前端负责人）
- **基线 SHA + 未提交差异摘要**：`main` / `e2214cd0`（`fix(strategy-daily): one UI-style 4:5 image per post + required hashtags (#97)`）；未提交新增文档：`docs/TRADEFI-BUSINESS-PLAN.md`、`docs/tradefi/`
- **前置证据**：已完整阅读 5 份执行合同（`docs/TRADEFI-BUSINESS-PLAN.md`、`docs/tradefi/PRD.md`、`docs/tradefi/API.md`、`docs/tradefi/SETTLEMENT.md`、`docs/tradefi/prompts/GEMINI.md`）
- **修改文件**：仅新增 `docs/tradefi/evidence/PHASE-0-HANDOFF.md`（Phase 0 只读核查，无业务代码变更）
- **命令及退出码**：
  - `git status -sb && git log -1 --oneline` → exit `0`
  - `pnpm exec tsc --noEmit` → exit `0`（0 errors）
  - `pnpm exec playwright --version` → `1.66.0`（exit `0`）
  - `pnpm exec jest --version` → `29.7.0`（exit `0`）

## 1. 现有架构与规范核查

1. **设计规范（`DESIGN.md` + `app/globals.css`）**：
   - 采用 `paper-terminal` 视觉基调（浅色 `#F7F6F3` 纸面 / `#FFFFFF` 卡片 / `#E4E2DD` 1px 细边；深色 `#0D0D0D` / `#141414`），Aeonik 正文 + JetBrains Mono `tabular-nums` 等宽数字，低饱和绿 `#1F7A4D` 与琥珀 `#8A6116`，克制无冗余 AI 渐变。
   - 已有 UI 基础组件：`components/ui/*`（Radix Dialog / Tabs / Select / Sheet / Badge / Button / Table / Tooltip 等）与 `recharts` 2.15.4。
2. **导航与旧入口保留**：
   - 保留 `/strategy`、`/strategies`、`/leaderboard`、`/trading` 及全部支付/Agent 路由（`/pay`、`/balances`、`/history`、`/agent-api`、`/agent-commerce` 等）。
   - TradeFi 新增独立路由前缀 `/invest/*`，挂载在 `app/(products)/invest/` 下以复用现有 Header、ProductsSidebar 与 MobileNav，并在 `lib/products-config.ts` 中新增非破坏性入口。
3. **钱包上下文核查（`contexts/web3-context.tsx`）**：
   - 现有 `web3-context.tsx:628` 的 `sendToken` 与 `refreshBalances` 针对 TRON 主网 USDT 合约（`TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t`）。
   - TradeFi 严格遵守「只读 TRON、禁止请求主网签名、钱包余额不计入模拟资产」原则：不修改旧支付钱包逻辑，TradeFi 钱包面板独立消费 `GET /api/tradefi/v1/wallet/tron`（`mode: "readonly"`）。
4. **费用模块核查（`lib/strategies/strategy-fees.ts`）**：
   - 现有 20% 业绩费为旧估算模块，TradeFi 严格按 `API.md` / `SETTLEMENT.md` 使用 2 bps（0.02%）模拟双边应用费口径，不叠加业绩费。
5. **模拟样本生产隔离保证**：
   - 开发期前端模拟适配层封装在 `lib/tradefi/mock-adapter.ts`，仅在 `process.env.NODE_ENV !== "production"` 且 `process.env.NEXT_PUBLIC_TRADEFI_MOCK_ADAPTER !== "false"` 时生效。
   - 生产构建下 `isTradefiMockEnabled()` 恒为 `false`，任何样本数据绝不会流入生产，且 I1 联调只需设置 `NEXT_PUBLIC_TRADEFI_MOCK_ADAPTER=false` 即可一键切换至后端 `/api/tradefi/v1/*`。

## 2. 页面 → 接口 → 数据来源 → 正反例映射

| 阶段 | 页面路由 | 对应接口（`/api/tradefi/v1`） | 数据来源 / mode | 正例 | 预设反例 |
|---|---|---|---|---|---|
| F1 | `/invest` | `GET /portfolio`, `GET /follows`, `GET /strategies`, `GET /wallet/tron` | `paper` + `readonly`（严格分离） | 模拟总资产/昨日变化/可用预算/活跃跟随/精选策略；独立只读 TRON 卡片 | 匿名未连接可体验；钱包未绑定 (`409 WALLET_UNBOUND`) 不显示 0；上游 503 降级；陈旧数据标识 |
| F1 | `/invest/discover` | `GET /strategies?kind&risk&minDays&maxDrawdownBps&q&window&sort`, `GET /leaders/{id}` | `paper` | 策略/已授权交易员双视图；默认回撤升序；筛选风险/时长/最大回撤/搜索；分享链接直达详情 | 无匹配空状态；观察地址 (`verified=false`) 明确标为观察而非带单员；缺失指标显示 `--` 且排序置后 |
| F2 | `/invest/strategies/[id]` | `GET /strategies/{id}?window=7d\|30d\|90d`, `GET /leaders/{id}`, `POST /follows/preview`, `POST /follows` | `paper` | 信用档案（版本/风险原因/净曲线vs基准/回撤/费用/容量/更新时间）；预算→限额退出→费用确认→创建跟随 | 私有/不存在 404；拒绝条款不生效；超预算/超限 422；预览过期 409 需重算；预算变动自动失效预览 |
| F2 | `/invest/follows/[id]` | `GET /follows/{id}`, `GET /orders?followId`, `GET /fills?followId`, `POST /follows/{id}/actions` | `paper` | 固定回放样本（1000→1009.958000，fee 0.042000）与亏损样本（989.962000）；作者vs个人收益对比；暂停/恢复/退出 | 撤单中 202 保持 `stopping` 且刷新不显示已平仓；残余仓位明确展示；已停止不可恢复 409；版本冲突 409 |
| F3 | `/invest/portfolio` | `GET /portfolio`, `GET /orders`, `GET /fills`, `GET /ledger`, `GET /wallet/tron` | `paper` + `readonly` | 实际模拟成交、净盈亏、逐笔资金流水；独立 TRON 只读余额/网络/区块高度/时间 | 拒单 0 费用、部分成交按实扣费；钱包未绑定/链不符/地址切换告警，不把未连接显示为 0 |
| F3 | `/invest/creator` | `GET /leaders/{id}`, `POST /strategies`, `POST /strategies/{id}/revisions`, `POST /strategies/{id}/publish` | `paper` | 创建策略草稿、提交新版本、发布版本、生成分享链接、查看归属账单入口 | 未核实来源 403；版本冲突 409；发布提示旧跟随不自动迁移 |
| F3 | `/invest/statements` | `GET /statements?period`, `GET /statements/{id}`, `POST /statements/{id}/disputes`, `POST /statements/{id}/claim-preview` | `testnet` + `readonly` | 有渠道分账（12600/6300/23100）与无渠道分账（12600/29400）可复算；发起异议；Nile 测试领取预览 | 未到账 (`pending`/`review`) 不可领；争议 (`disputed`) 冻结不可领；未绑定/地址切换/链不符不可领；绝不请求主网签名 |

## 3. 契约缺口与最小变更建议

- `API.md` 契约已覆盖 F1–F3 全部核心读写路径。
- **最小补充建议（供 Sol 在 B1–B3 对齐，不阻塞前端开发）**：
  1. `GET /follows/{id}` 建议附带 `strategyId`、`strategyName`、`revisionId`（或在 `config.revisionId` 外补充展示用 `strategyName`），避免前端二次查策略详情。
  2. `GET /statements/{id}` 建议返回 `attributionMode: "with_channel" | "direct"` 或 `channelShareBps` 以便收款人核对有/无渠道分账公式。
  3. 匿名访客事件上报（`share_open` 等 7 类事件）当前在 `PRD.md` 定义但未在 `API.md` 列出路径，前端先通过可插拔的同意门控遥测队列（仅记录 `visitorId, source, strategyVersion, occurredAtUtc, eventId`，不含私钥/明文钱包）在本地记录，待 Sol 确认端点后在 I1 接线。

## 4. 验收结论

- **结论**：`PASS`
- **下步**：自动进入 **F1（首页 `/invest` 与发现广场 `/invest/discover`）**。
