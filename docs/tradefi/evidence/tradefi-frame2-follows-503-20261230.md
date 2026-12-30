# ③ 业务接线 + 逐个解除 503 + ④ POST /follows 201（第 2 帧实测）

- 2026-12-30 00:35:35 开始，01:00 完成实测。隔离 PostgreSQL 容器 `tradefi-frame2-0045`（本轮新建，绑定 `127.0.0.1:5437`，库 `frame2`）；Next dev 监听 3101，隔离 env 注入 `DATABASE_URL`/`DIRECT_DATABASE_URL`；未触前端树/集成树（集成树仅只读参考 `i1b-success.spec.ts`）；`tradefi_execution` 草稿闸原样保留；未提交未推送。
- 隔离库依次应用：`tradefi-b1.sql`、`tradefi-budget.sql`、`tradefi-follows.sql`、`paper-ledger-b3.sql`、`paper-fee-entry.sql`、`paper-http-entry.sql`、`paper-reconciliation.sql`；种子=最小认证表（`auth_users`/`auth_sessions`/`embedded_wallets`，绕开 Supabase `auth.uid()` 依赖）+ 虚构用户 A/B（session 令牌 `isolated-test-session-a/b` 的 sha256）+ 预算账户各 1000.000000 + 已发布策略 `22222222-2222-4222-8222-222222222222`（strategy⇄revision 自引用约束需先插 NULL 再 UPDATE 回填）。
- 排障记录（如实）：带会话 401 两轮——①`embedded_wallets` 缺 `address` 列（verifySession LEFT JOIN 需要）②`auth_sessions` 缺 `device_fingerprint/ip_address/user_agent` 列且过期 1 天落在 7 天轮换阈值内触发 createSession 失败；补列 + 过期拉到 365 天后 401→503 基线与既有证据一致。

## 每个 503 解除前后 HTTP 状态对照（同容器同服务实测）

| 端点 | BEFORE（匿名） | BEFORE（虚构用户） | AFTER（匿名） | AFTER（用户） |
|---|---|---|---|---|
| POST /api/tradefi/v1/follows | 401 | 503 | 401 | **201**（`data.id` 非空，I1b 期望满足） |
| GET /portfolio | 401 | 503 | 401 | 200 权威源读数 |
| GET /orders | 401 | 503 | 401 | 200 `{items:[],nextCursor:null}` |
| GET /fills | 401 | 503 | 401 | 200 同上 |
| GET /ledger | 401 | 503 | 401 | 200 同上 |

## 改动（最小 diff，全部服务端注入主体）

- `lib/server/tradefi/follows.ts`：`transaction`/`subject` 导出复用；`confirmFollow` 在 reserve 后新增 provision——`INSERT INTO paper_ledger.accounts(id,owner_id,usdt_units,btc_units) VALUES ('paper:'||followId, owner, budgetUnits, 0) ON CONFLICT DO NOTHING`（旧账户表=余额唯一权威，初始额=跟单预算，PK 幂等）。
- `lib/server/tradefi/paper-queries.ts`（新）：四查询读权威源——余额=`paper_ledger.accounts`，明细/费用=`paper_sim.journal` 按 `ledger_fill_id` 对齐（对齐口径同 `scripts/paper-reconciliation.sql`）；每事务 `set_config('tradefi.subject',…,true)` 事务级注入，绝不采信客户端。
- 四个查询 `route.ts` + `follows/route.ts`：503 桩替换为真实处理；`success(payload, 201)` 满足 I1b。
- `follow-http.ts`：`42501`→`403 FORBIDDEN` 映射（受控入口拒绝型错误）。
- `__tests__/tradefi/paper-query-http.test.ts`：改为「401 拒匿名 + 无库时 503 DATABASE_UNAVAILABLE 不伪造数据」；`follow-http.test.ts`：旧「解除前禁止激活」守卫按本帧授权改写为「201 + 确认走 confirmFollow + 拒绝不伪造成功」。

## 正反例实测（curl，真实 HTTP，全部亲测）

| 用例 | 结果 |
|---|---|
| preview→confirm（用户 A） | preview 200；confirm **201**，id=`cf33ab83-aa44-4cdb-82eb-d095346fc734` |
| 同 key 重复 confirm | 返回同一 id（`tradefi_follow_requests` 幂等重放）|
| 同 key 异体 confirm | 409 `IDEMPOTENCY_CONFLICT` |
| 跨用户：B 确认 A 的 previewId | 404 `PREVIEW_NOT_FOUND`（不泄露存在性）|
| 匿名 GET/POST | 401 `UNAUTHENTICATED` |
| confirm 后 GET /portfolio | `usdtUnits=1000000000`（=预算 1000.000000 入旧账户表）、`reservedCash=1000.000000` |
| confirm 后 GET /follows | 200 列表含该 follow（active）|
| 503 残留 | v1 树五端点均无 503；`/events` 为 405（GET 未定义，非 503），`/strategies` 200 |
| 单测/类型 | `pnpm exec jest __tests__/tradefi/ --runInBand`：12 套件 50 过 0 红；`tsc --noEmit` 无 tradefi 错误 |

## 复跑命令清单（每轮新建容器，勿复用）

```bash
C=tradefi-frame2-$(date +%H%M)
docker run -d --name $C -p 127.0.0.1:5437:5432 -e POSTGRES_PASSWORD=frame2 -e POSTGRES_DB=frame2 postgres:16-alpine
until docker exec $C pg_isready -U postgres -q; do sleep 1; done
cd /Users/aricredemption/Projects/Protocol-Bank-sol
for f in scripts/tradefi-b1.sql scripts/tradefi-budget.sql scripts/tradefi-follows.sql scripts/paper-ledger-b3.sql scripts/paper-fee-entry.sql scripts/paper-http-entry.sql scripts/paper-reconciliation.sql; do
  docker exec -i $C psql -X -q -v ON_ERROR_STOP=1 -U postgres -d frame2 < $f || exit 1; done
# 种子：最小认证表 + A/B 用户与 session + 预算账户 + 策略（见本文件上方 SQL 顺序；embedded_wallets 需含 address 列，
# auth_sessions 需含 device_fingerprint/ip_address/user_agent 列且 expires_at>7 天外）
DATABASE_URL='postgresql://postgres:frame2@127.0.0.1:5437/frame2' DIRECT_DATABASE_URL="$DATABASE_URL" \
  pnpm exec next dev --port 3101 &   # 等根路径 200
B='http://127.0.0.1:3101/api/tradefi/v1'
curl -s -X POST -H 'Cookie: pb_session=isolated-test-session-a; __csrf=t2' -H 'x-csrf-token: t2' -H 'Idempotency-Key: k1' -H 'Content-Type: application/json' \
  -d '{"revisionId":"22222222-2222-4222-8222-222222222222","budget":"1000.000000","symbol":"BTC/USDT","maxOrder":"500.000000","maxPosition":"1000.000000","maxSlippageBps":50,"lossLimitBps":500,"entry":"next_signal"}' $B/follows/preview
# 用返回 previewId 组 confirm 体，POST $B/follows → 期望 201；同 key 重放同 id；异体 409；B 用 A 的 previewId → 404
docker rm -f $C   # 收尾
```

## 局限与剩余缺口

- 信号→订单→成交执行引擎未接线（`order-state.ts` 仍是纯函数；`tradefi_execution` 草稿闸未动），orders/fills 当前合法返回空集；下一帧接引擎时必须走 `paper_sim.http_create_order/http_record_fill`（第 1 帧已建好的唯一受控入口）。
- 跨用户 42501→403 映射已落地但未在 HTTP 层触发（引擎未接，暂无 42501 路径可打）；已实测的跨用户形态是 preview 404。
- I1b 端到端（真实浏览器 Playwright，含前端 `/api/csrf`、cookie、跳转 `/invest/follows/{id}`）本帧未跑——按帧指令「不等前端、不启动前端服务」；HTTP 合同（201 + `data.id`）已按 spec 期望逐字满足。
- provision 用直连 INSERT（可信服务端 bootstrap 先例，PK 幂等）；若后续收紧为受限角色连接，应改走专用受控函数。
