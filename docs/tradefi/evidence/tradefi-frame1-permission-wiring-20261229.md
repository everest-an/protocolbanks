# 受控入口权限 + record_fill 最小业务路径验收（第 1 帧关①②）

- 北京时间 2026-12-29 23:55:44 开始，23:59:11 完成全部实测。只在两个 network-none 全新临时容器（`tradefi-frame1-red-0000` / `tradefi-frame1-green-0002`，`postgres:16-alpine`）内新建库执行；未修改共享库、HTTP 路由、旧草稿闸（`scripts/tradefi-paper-execution.sql` 的 `PAPER_EXECUTION_UNSAFE_DRAFT` 原样保留）、任何 503；未触碰前端树与集成树；未提交。
- 中间失败已如实记录：第一次 GREEN（容器 `tradefi-frame1-green-0001`）因 `paper_sim.http_record_fill` 内局部变量 `owner_id` 与列名同名报 `column reference "owner_id" is ambiguous` 退出 3，改名 `v_owner` 并限定 `o.owner_id` 后在新库重跑通过。

## ① 权限方案（已落地，未解除任何 503）

新增 `scripts/paper-http-entry.sql`（在 `paper-ledger-b3.sql`、`paper-fee-entry.sql` 之后应用，不改两份已验证脚本的一字）：
- `paper_sim.http_create_order` / `paper_sim.http_record_fill`：新增 SECURITY DEFINER 包装入口，`SET search_path = pg_catalog, paper_sim, paper_ledger`，从会话 GUC `tradefi.subject` 取主体（复用 `tradefi_execution.place_order/record_fill` 既有信任模型），主体为空或非订单 owner 一律 `42501`。包装只委托既有 `paper_sim.create_order/record_fill`，费用语义零改动（服务端按报价快照 + 订单锁定费率复算，调用方无任何金额参数）。
- `REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA paper_ledger FROM PUBLIC`：关闭旧净额入口（`paper_ledger.record_fill` 接受调用方净额）的 PUBLIC 直呼旁路（此前证据确认其默认 PUBLIC EXECUTE=true）。
- 授权面：受限角色只给 `paper_sim` schema USAGE + 两个 `http_*` 的 EXECUTE；全部表与内部函数零授权。两个包装出厂即 `REVOKE ALL … FROM PUBLIC`，按环境显式授权。

## ② 最小业务路径正反例（全部通过，exit 0）

受限角色 `tradefi_http`（NOLOGIN、无表权限）以 subject 驱动 订单→成交 全链路：

| 用例 | 结果 |
|---|---|
| 正例：A 下单 + 0.00040000 BTC @100000 部分成交 | gross=40000000、fee=8000（服务端复算，调用方未传任何金额）；A 余额 959992000（=1000−40.008，固定验收数字复现）、BTC=40000 |
| 漏费请求被拒绝 | 直呼旧 `paper_ledger.record_fill`（调用方净额 40000000 无费）→ `insufficient_privilege`；直呼内部 `paper_sim.record_fill` → `insufficient_privilege`；受控入口结构上不收金额参数 |
| 重复回调幂等 | 同一 `ext-a1` 共回调 10 次（1+9），始终同一 fill id，`sim_fills`/`ledger_fills` 各=2（A、B 各 1 笔），订单 filled=40000 未重复入账 |
| 双用户资金隔离 | B 直呼 A 的订单成交→42501；B 用 A 的账户下单→`account unavailable`；A、B 各自成交后余额独立正确（各 959992000/40000） |
| 旁路清零 | 测试库无 `ext-bypass`/`ext-direct`/`ext-cross` 残留成交；受限角色读表、改报价均 `insufficient_privilege` |
| 复式平衡 | 每笔成交在 `paper_sim.journal` 与 `paper_ledger.entries` 逐资产、逐 fill 求和=0 |

RED（修复前状态复现，容器 `tradefi-frame1-red-0000`，未应用新迁移）：正常路径 `paper_sim.record_fill` 以受限角色执行退出 3，`permission denied for table orders`，且 `sim_fills=0`、`ledger_fills=0`、账户余额 1000000000——零部分写入，与 `sol-permission-result-20261229.md` 一致。

## 可复跑命令清单（每轮新容器新库，勿在已有库直接跑测试 SQL）

```bash
# GREEN（期望最后一条退出 0，NOTICE: FRAME1 GREEN OK …）
C=tradefi-frame1-green-$(date +%H%M%S)
docker run -d --name $C --network none -e POSTGRES_PASSWORD=x postgres:16-alpine
until docker exec $C pg_isready -U postgres -q; do sleep 1; done
docker exec $C psql -X -q -U postgres -c "CREATE DATABASE frame1_green;"
cd /Users/aricredemption/Projects/Protocol-Bank-sol
for f in scripts/paper-ledger-b3.sql scripts/paper-fee-entry.sql scripts/paper-http-entry.sql; do
  docker exec -i $C psql -X -q -v ON_ERROR_STOP=1 -U postgres -d frame1_green < $f || exit 1
done
docker exec -i $C psql -X -q -v ON_ERROR_STOP=1 -U postgres -d frame1_green \
  < docs/tradefi/evidence/tradefi-frame1-green-20261229.sql; echo "GREEN_EXIT=$?"

# RED（不应用 paper-http-entry.sql，期望退出 3 且报 permission denied for table orders）
# 把上面库名换 frame1_red、文件列表去掉 scripts/paper-http-entry.sql、
# 测试文件换 docs/tradefi/evidence/tradefi-frame1-red-20261229.sql 即可。
docker rm -f $C   # 收尾
```

## 局限与剩余缺口

- 主体信任边界：`tradefi.subject` 必须由可信 HTTP 服务端按请求注入（`SET LOCAL`），客户端不可输入；库层无法区分是谁设置的 GUC——与既有 `tradefi_execution` 设计同一模型，靠服务层保证。
- 测试库函数 owner 为超级用户；生产应使用专用非超级用户 owner 同时拥有 `paper_sim` 与 `paper_ledger`（DEFINER 依赖 owner 权限调用内部函数），应用迁移时需按此建 owner。
- 本帧只覆盖 orders→fills 最小路径；follows/signals 与 `tradefi_execution` 绑定仍在草稿闸后，HTTP 侧接线与 5×503 未动，待①②证据（本文）后下一帧逐个开放（③），再做 ④ 联调（I1b 期望 POST /follows 201）。
- 未验证：并发成交竞争窗口、REPLAY 类脚本在新 subject 守卫下的回归（本帧未改 `record_fill` 语义，1009.958000/989.962000 回放数字维持既有证据，未重跑）。
