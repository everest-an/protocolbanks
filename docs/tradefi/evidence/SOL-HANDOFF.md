# Protocol Banks TradeFi 前端阶段完成交接包（Gemini → GPT Sol）

- **基线版本**：`main` @ `e2214cd0`（原工作树 `/Users/aricredemption/Projects/Protocol-Bank`，未提交/未推送）
- **当前状态**：Phase 0、F1、F2、F3 **全部 PASS**；已停止前端独立开发，等待 GPT Sol 后端 B1–B4 / C2 就绪后按 PRD `I1a–I1e` 进入滚动联调。**本交接不宣称整个产品开发完成。**

---

## 1. 已完成页面与路由清单

| 阶段 | 路由 | 文件路径 | 核心功能 |
|---|---|---|---|
| 公共外壳 | `/invest/*` | `app/(products)/invest/layout.tsx`、`components/tradefi/tradefi-shell.tsx` | 常驻 `PAPER · TESTNET` 模拟与测试网标识、子导航栏 |
| 公共组件 | 嵌入式 | `components/tradefi/tron-readonly-card.tsx` | 独立 TRON 只读钱包视图（不计入模拟资产、不触发主网签名） |
| F1 | `/invest` | `app/(products)/invest/page.tsx` | 支付宝理财风格模拟资产总览、风险披露、跟随概览、低回撤精选入口 |
| F1 | `/invest/discover` | `app/(products)/invest/discover/page.tsx` | Binance/Composer 风格双视图发现广场（量化策略/已授权带单员）、筛选、默认回撤升序、观察地址隔离 |
| F2 | `/invest/strategies/[id]` | `app/(products)/invest/strategies/[id]/page.tsx` | 策略信用档案、7/30/90 日净值曲线 vs BTC 基准、独立模拟预算配置、费用预览、条款确认与分享归因 |
| F2 | `/invest/follows/[id]` | `app/(products)/invest/follows/[id]/page.tsx` | 跟随详情、作者 vs 个人成交对比、暂停/恢复/停止（keep/close）、HTTP 202 `stopping` 与残余仓位刷新持久化 |
| F3 | `/invest/portfolio` | `app/(products)/invest/portfolio/page.tsx` | 模拟资产汇总、持仓/成交/订单/流水四标签明细（6/8 位原始精度）与独立只读钱包 |
| F3 | `/invest/creator` | `app/(products)/invest/creator/page.tsx` | 作者策略版本管理、新建草稿（未核验来源 403）、新建版本（`expectedVersion`）、发布与分享链接 |
| F3 | `/invest/statements` | `app/(products)/invest/statements/page.tsx` | 作者/渠道本人可见分账账单（有/无渠道归属）、异议冻结与 TRON Nile 只读测试领取预览 |

旧入口保留验证：`/pay`、`/balances`、`/history`、`/strategy`、`/leaderboard`、`/trading` 均保持原路由与原行为无回归。

---

## 2. 页面与 API 对应关系（严格对齐 `docs/tradefi/API.md`）

客户端统一入口：`lib/tradefi/client.ts`（所有 `POST` 自动附带 `Idempotency-Key` 请求头；类型定义见 `lib/tradefi/types.ts`）。

| 页面 / 组件 | 调用的 v1 接口 | 说明 |
|---|---|---|
| `/invest` | `GET /api/tradefi/v1/portfolio`、`GET /api/tradefi/v1/follows`、`GET /api/tradefi/v1/strategies`、`GET /api/tradefi/v1/wallet/tron` | 账户余额与 TRON 只读余额完全隔离 |
| `/invest/discover` | `GET /api/tradefi/v1/strategies`（`kind/risk/minDays/maxDrawdownBps/q/window/sort`）、`GET /api/tradefi/v1/leaders` | 默认 `sort=drawdown` 升序，缺失指标返回 `null` 排末尾 |
| `/invest/strategies/[id]` | `GET /api/tradefi/v1/strategies/:id?window=7d\|30d\|90d`、`GET /api/tradefi/v1/portfolio`、`POST /api/tradefi/v1/follows/preview`、`POST /api/tradefi/v1/follows` | 仅 `entry: "next_signal"`，确认须携带 `previewId` 与 `acceptedTermsVersion` |
| `/invest/follows/[id]` | `GET /api/tradefi/v1/follows/:id`、`GET /api/tradefi/v1/orders?followId=...`、`GET /api/tradefi/v1/fills?followId=...`、`POST /api/tradefi/v1/follows/:id/actions` | 需 `expectedVersion`；停止含挂单/残余仓位返回 HTTP 202 `stopping` |
| `/invest/portfolio` | `GET /api/tradefi/v1/portfolio`、`GET /api/tradefi/v1/orders`、`GET /api/tradefi/v1/fills`、`GET /api/tradefi/v1/ledger`、`GET /api/tradefi/v1/wallet/tron` | 原始 6/8 位字符串展示 |
| `/invest/creator` | `GET /api/tradefi/v1/leaders/:id`、`POST /api/tradefi/v1/creator/strategies`、`POST /api/tradefi/v1/creator/strategies/:id/revisions`、`POST /api/tradefi/v1/creator/strategies/:id/publish` | 均使用 `expectedVersion` 乐观锁 |
| `/invest/statements` | `GET /api/tradefi/v1/statements?period=...`、`POST /api/tradefi/v1/statements/:id/disputes`、`POST /api/tradefi/v1/statements/:id/claim-preview`、`GET /api/tradefi/v1/wallet/tron` | 仅返回 Nile 测试领取只读预览，不触发主网交易签名 |

---

## 3. 模拟数据（Mock Adapter）及关闭方式

- **文件位置**：`lib/tradefi/mock-adapter.ts`（含 `API.md` 固定回放样本与 `SETTLEMENT.md` 有/无渠道分账样本，状态持久化于浏览器 `localStorage` 键 `pb_tradefi_dev_mock_state_v1`）。
- **生产强隔离保证**（已由 Jest 单测验证）：
  - 当 `process.env.NODE_ENV === "production"` 时，`isTradefiMockEnabled()` **恒返回 `false`**，模拟数据绝不可能流入生产。
- **联调关闭方式（I1a–I1e）**：
  - 在开发环境设置环境变量 `NEXT_PUBLIC_TRADEFI_MOCK_ADAPTER=false` 即可关闭前端替身，所有请求自动切换至真实同源 `/api/tradefi/v1/*` 接口（同时保留后端 `paper` / `testnet` 模式）。

---

## 4. 交互状态与异常场景清单

- **缺失与陈旧**：`null` 指标统一渲染 `--`（绝不渲染 `0`）；`updatedAt > 24h` 展示陈旧提示。
- **权限与 404/403**：未公开策略返回 404 UI；未核验信号源创建策略返回 403；匿名用户可完整浏览广场与详情无需强制签名。
- **跟单边界**：超可用预算 422；预览过期 409 `PREVIEW_EXPIRED`；修改预算自动作废旧预览；拒绝确认不创建跟随；暂停明确标注「保留持仓、不等于平仓」；停止存在残余仓位返回 202 `stopping` 且刷新不误报已平仓。
- **钱包与分账守卫**：TRON 未绑定（409 `WALLET_UNBOUND`）显示 `余额：--`；主网（`tron-mainnet`）、地址切换不符（`ADDRESS_MISMATCH`）、账单未到账（`pending`）、争议中（`disputed`）均阻断测试领取预览。
- **匿名漏斗埋点**：`lib/tradefi/telemetry.ts` 仅在用户同意后记录 `share_open`、`detail_view`、`paper_follow`、`first_signal`、`report_view`、`pause`、`stop`，不采集私钥与明文钱包。

---

## 5. 实际测试结果与脱敏截图

- **类型与契约单元测试**：`pnpm exec tsc --noEmit && pnpm exec jest __tests__/tradefi/tradefi-contract.test.ts` → **PASS**（0 TS error；10/10 Jest 用例通过，0.492s）。
- **浏览器端到端回归**（本机单实例健康服务 `http://localhost:3200`，避开后端 `3101`；单进程隔离执行）：
  - `f1.spec.ts` → **PASS**（14.9s，390/768/1440 三视口横向溢出 `<= 2px`，0 console error）
  - `f2.spec.ts` → **PASS**（13.8s，390/768/1440 三视口横向溢出 `<= 2px`，0 console error）
  - `f3.spec.ts` → **PASS**（21.2s，390/768/1440 三视口横向溢出 `<= 2px`，0 console error）
- **截图目录（共 21 张全页截图）**：
  - `docs/tradefi/evidence/f1/`（6 张：`invest-home-*`、`invest-discover-*`）
  - `docs/tradefi/evidence/f2/`（6 张：`strategy-detail-*`、`follow-stopping-*`）
  - `docs/tradefi/evidence/f3/`（9 张：`portfolio-*`、`creator-*`、`statements-*`）
- **迭代日志**：`docs/tradefi/evidence/GEMINI-PROGRESS.md`

---

## 6. 尚未解决事项与 I1 联调前需对齐项

1. **后端接口尚未配对（BLOCKED for I1，不影响 F1–F3 本地验收）**：待 GPT Sol 完成 B1–B4/C2 并提供可复现接口实测后，按 `I1a–I1e` 逐模块关闭前端替身并执行双用户实测与刷新重登验证。
2. **作者工作台当前默认读取 `ldr-alpha-desk`**：I1c 联调时需与后端确认当前登录作者的 `GET /api/tradefi/v1/leaders/me` 或由会话态返回当前 `leaderId`。
3. **本机旧进程提示**：端口 `3100` 存在历史遗留进程（PID `34983`，`/invest` 请求超时），因沙盒权限限制无法由前端进程终止，已在空闲端口 `3200` 完成全部回归；联调前可由宿主按需清理该进程。
