# H1 — Hyperliquid 主网真实行情进模拟盘（帧实测）

- 2026-12-30 04:05–04:18 CST。隔离容器 `tradefi-h1`（新建，127.0.0.1:5451，loopback）；Next dev 3103 隔离 env；R1 bootstrap 一键引导 + `tradefi-h1-feed-status.sql`。未提交未推送（本帧约束）；未触前端树；草稿闸与已解除 503 原样。
- 新增件：`scripts/tradefi-hl-feed.ts`（独立喂价进程）+ `scripts/tradefi-h1-feed-status.sql`（paper_sim.feed_status 单例行状态表）。复用 H0 审计结论：同端点 `api.hyperliquid.xyz/info`（network.ts 单一真源）、同字段语义（midPx ?? markPx，ctxs 与 universe 同序）、十进制字符串价格。
- 价格标度：HL midPx 字符串 → 1e6 整数单位（floor 截断，无浮点），与既有 tick/引擎样本（100000→100000000000）同标度。

## 全链路实测（真实 HTTP + 真实 HL 主网行情，只读无签名）

| 步骤 | 实测 |
|---|---|
| 喂价进程起 | feed_status=**live** failures=0；hl_mainnet 报价行入 paper_sim.quotes（带 observed_at） |
| 真实价开仓 seq1 target 1000bps | buy 208726 filled；**fill price=47909500000 == 最新 HL tick**（47909.5 USDT 真实 mid）；该价存在 1 行 hl_mainnet quote（溯源成立） |
| 等真实行情变动 | 47909500000 → **47911500000**（真实波动，非注入） |
| 平仓 seq2 target 0 | sell 208726 filled；fill price=**47911500000** == 最新 tick |
| 余额/盈亏 | paper 余额 1000000000→**999964176**（−0.035824 USDT，真实价差+双边费驱动）；netPnl 随真实行情变化 |
| 断网降级 | 喂价指向死端点（127.0.0.1:1）：feed_status=**degraded** err='fetch failed' fails=4（指数退避）；**ticks 3→3、hl_quotes 2→2 零假价**（价格缺口如实留白） |
| 手动报价回放 | feed 停止期 psql 手动插 tick 50000000000 → seq3 成交价精确=**50000000000**（手动通道保留，测试回放可用） |
| 停机 | SIGTERM → feed_status=**stopped**，干净退出 |

## 降级纪律（承载体）

- 拉价失败 → **零插入**（不造价新、不用旧价填坑）；失败计数/末次错误/状态落 `paper_sim.feed_status`（REVOKE FROM PUBLIC，仅可信进程写）。
- 退避：2s×2^n 封顶 60s；恢复成功自动回 live，last_ok_at 保留历史。
- 手动报价通道不受喂价进程独占：market_ticks 直插（可信位）继续可用——即帧3 记录的「生产化需独立行情进程走受控登记入口」的落地。

## 边界与局限（如实）

- 只读行情：无 WS（轮询 10s 默认，TRADEFI_HL_FEED_INTERVAL_MS 可调）；无下单/无签名/无密钥加载（H2/H3 之前引擎仍为 paper_sim 全链路）。
- 主网行情免费只读，但真实流动性与 testnet 无关；testnet 宇宙小不验价格真实性（H0 审计 §6.1）。
- midPx 缺失时用 markPx 兜底（旧模块下单路径同语义）；两者皆缺则该 tick 拒绝并计 degraded。
- 轮询频率 10s×单请求，HL info 端点限慷慨；若提频需自评估限。
