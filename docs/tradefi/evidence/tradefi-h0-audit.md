# TradFi H0 审计 — 旧交易舱 Hyperliquid 资产可复用性

- 审计时间：2026-12-30 03:34–03:55 CST（H0 并行只读会话）
- 审计对象：`/Users/aricredemption/Projects/Protocol-Bank`（旧引擎，只读未改动）
- 服务对象：`/Users/aricredemption/Projects/Protocol-Bank-sol` tradefi 执行引擎接入真实 HL 行情
- 方法：源码通读（下方点名文件全量过一遍），未运行任何下单/未读密钥内容

---

## 1. 行情源（paper_sim.quotes 接入所需适配层）

**取数位置：`lib/trading/hyperliquid.ts`（HyperliquidClient，纯读、无签名、内存缓存）**

| 接口 | 端点 | 字段 | 缓存 TTL |
|---|---|---|---|
| `metaAndAssetCtxs()` | POST `{infoUrl}` type=meta + metaAndAssetCtxs | universe{name,szDecimals} + ctx{dayNtlVlm, markPx, midPx, prevDayPx, funding, openInterest, oraclePx} | 30s |
| `candles(coin, 1h\|4h\|1d, days)` | type=candleSnapshot | OHLCV（API 返回 string，已 coerce 成 number） | 300s |
| `candlesRange(coin, interval, start, end)` | 同上，显式时间窗（长回测窗用） | 同上 | 300s |
| `fundingHistory(coin, start, end)` | type=fundingHistory | 每小时 funding，响应上限 ~500 点需调用方翻页去重 | 300s |

**频率/驱动**：无 WebSocket，纯轮询。两条驱动路径：
- tick-on-demand：`app/api/trading/overview/route.ts` 每次请求 `maybeTick()`（过期才扫）
- 常驻循环：`backend/trading-agent.ts`（47 行 shim）`setInterval` 30s 调 `agent.maybeTick()`

**端点切换**：`lib/trading/network.ts` 单一真源，`HYPERLIQUID_NETWORK` env（unset→mainnet fail-safe）。mainnet `https://api.hyperliquid.xyz/info`，testnet `https://api.hyperliquid-testnet.xyz/info`。

**paper_sim.quotes 所需适配层**：
1. 复用 `HyperliquidClient` 原类或抽 fetch+cache 核心（零第三方依赖，只有本仓 network config）；
2. 三价选价语义要继承：下单路径 `getAssetContext` 用 `midPx ?? markPx`（exchange.ts:347），列表价用 ctx 全量——paper_sim 需显式声明用哪一价；
3. interval 枚举只有 1h/4h/1d——要分钟线需扩枚举（HL API 本身支持更细粒度）；
4. 轮询→quotes 源的桥：直接每 tick 拉一次 `metaAndAssetCtxs` 即可（30s 缓存天然限流），不必上 WS。

## 2. 签名与下单（`lib/trading/exchange.ts` + `live-executor.ts`）

**EIP-712 实现**：手工 hash（AbiCoder/keccak 原语，注释明确为兼容 `HyperliquidTransaction:` 冒号型名），自称 byte-for-byte 移植官方 hyperliquid-python-sdk `utils/signing.py`：
- L1 action：`action_hash = keccak(msgpack(action) ++ uint64be(nonce) ++ vault_bytes)`（vault=null 时补 `0x00`），phantom agent domain `{name:"Exchange", version:"1", chainId:1337, verifyingContract:0x0}`，source `"a"`/`"b"`。与现行官方文档一致。
- approveAgent（用户签名）：domain `{name:"HyperliquidSignTransaction", version:"1", chainId:0x66eee(=421614), verifyingContract:0x0}`，primaryType `HyperliquidTransaction:ApproveAgent`，message `{hyperliquidChain, agentAddress, agentName, nonce}`；`signatureChainId` 两网固定 `0x66eee`。与现行官方文档一致（本地还做了 `recoverSigner` 回验再提交）。
- **判定：签名层匹配现行 API，可直接复用**。建议接入前在 testnet 走一遍 approve→下单作为最终活体验证（代码注释引用 2026-10-15/10-09 真实事故，证明此路径曾在 mainnet 真跑过）。

**IOC 下单**：`placeMarketOrder`（exchange.ts:360）— 激进限价 `tif:"Ioc"`（SDK 语义的市价单），滑点默认 5%，价遵守 5 位有效数字 + `6−szDecimals` 位小数（`roundPriceToVenue`），量 floor 到 szDecimals，最低 $10 名义额（`MIN_ORDER_VALUE_USD`），支持 `cloid`（0x+32hex）精确回报。
**撤单**：**全仓无 cancel 实现**（grep 无任何 `type:"cancel"`）。现设计依赖 IOC 不留挂单 + `resting` 视为 uncertain 兜底。若 sol 策略要用挂单限价，需补 `cancel`/`cancelByCloid`（工作量 ~0.5d）。
**成交回报**：`live-executor.ts` 解析 `{status:"ok", response.data.statuses[{filled|error|resting}]}`；`getOrderStatus`（info orderStatus，cloid 精确判"到达/未到达"）；`getUserState`（clearinghouseState）全量持仓。
**成熟度**：下单链路经生产事故打磨——四态 `OrderResult`（ok / rejected / uncertain / **preSubmit**）+ `PreSubmitError`/`MarketDataUnavailableError`（网络故障不得混报"未知市场"或"可能已到达"）是本仓最有价值的语义资产。

## 3. 密钥托管（`lib/trading/keys.ts`）

- AES-256-GCM：随机 12B IV + auth tag，密文 `{iv,tag,data}` hex 三元组。
- 主密钥：`TRADING_KEY_SECRET` env（64 hex 或 passphrase sha256）；**无 fallback，缺密钥 fail-closed**（`hasKeySecret()` 前置闸）。
- 存取路径：双写——本地文件 `.data/trading/live/<wallet>.json`（0o600，dev/local）；Prisma `TradingAccount` 行 write-through（生产持久副本）；serverless 冷启动 `hydrateAgentKeyFromDb` 从 DB 重建本地文件。
- 撤销：`revokeAgentKey` 先清 DB 行再删文件（失败保留本地可重试），链上撤销是用户侧动作（agent 无提现权，HL 原生语义）。
- 缺口：无 KMS/HSM，密钥本质躺在 env+DB；sol 若有自己的 schema 只需换 storage adapter，**加密方案本身直接复用**。

## 4. 熔断与风控

- `lib/trading/risk.ts`（纯函数，参数化）：日熔断 `dailyRisk`——日亏 ≥5% 停新开仓、≥8% 清全部（`killAll`）；仓位 15% equity/笔、上限 3 仓、最低 $20 名义、24h 量 ≥$1M 宇宙过滤；TP30%/SL15%；费率 4.5bps+滑点 5bps+逐小时 funding 计提；杠杆 2x；approvalMode auto|manual。
- **uncertain-order 处理（`lib/trading/agent.ts`）**：现行代码是"**不 halt、不重试、下 tick 自动对账**"——入场 uncertain（~L1129）登记 verifying 项交给对账；平仓 uncertain（~L589-611）同策略。
- **每 tick 对账 `reconcileWithVenue`（agent.ts:155）**：live 模式 tick 第一步——采纳交易所以外的未跟踪仓位、剔除交易所已消失仓位、cloid 逐单 orderStatus 精确解（`order`/`unknownOid`）、5 分钟无变化释放、cash/equity 锚定到 `accountValue`（会计漂移活不过一个 tick）。
- 触发入口：tick 主循环（agent.ts:302-310）+ `app/api/trading/actions/route.ts`（pause/resume/stop/approve/reject/set_approval；live 禁 reset）。
- **文档漂移警示**：`docs/GO_LIVE_CHECKLIST.md` §"UNCERTAIN notice" 仍写旧版"agent **stops**…Resume AI"行为，与现行"自动对账不 halt"代码不一致——复用时以代码为准，文档作废。

## 5. 复用清单

| 项 | 判定 | 说明 |
|---|---|---|
| hyperliquid.ts `HyperliquidClient`（行情 fetch+cache） | 【直接复用】 | 零依赖纯读，paper_sim.quotes 直接挂 |
| network.ts 网络开关 | 【直接复用】 | mainnet/testnet 单一真源 |
| exchange.ts EIP-712（approveAgent + L1 签名） | 【直接复用】 | 手工 hash，匹配现行官方 API |
| exchange.ts 下单/定价/尺寸规则（roundPrice/floorSize/aggressivePrice/$10 下限） | 【直接复用】 | venue 约束全部内置 |
| exchange.ts 查询（getUserState/getOrderStatus/coinToIndex） | 【直接复用】 | |
| live-executor.ts 四态 OrderResult + PreSubmitError 族 | 【直接复用】 | uncertain/preSubmit 语义是核心资产，勿重写 |
| keys.ts AES-256-GCM 方案 | 【直接复用，storage 换适配 ~0.5d】 | 加密/回验/撤销顺序照搬，存储层换 sol 自己的 |
| risk.ts 参数化风控 | 【需改造 ~0.5d】 | 结构照搬，参数对齐 sol 预算制（名义额/费率） |
| agent.ts reconcileWithVenue 对账语义 | 【需改造 ~1-2d】 | 移植对账+cloid 解析+venue 锚定逻辑，**不搬 1497 行引擎**（与 paper_sim 模型异构） |
| factors.ts / indicators.ts | 【直接复用】 | 纯函数、有单测 |
| backend/trading-agent.ts | 【需重写】 | 47 行 shim，仅作循环形态参考 |
| app/api/trading/{overview,actions} | 【需重写】 | 深耦合旧 SIWE+Prisma+store |
| app/api/trading/live/agent-wallet（approveAgent 生命周期） | 【需改造 ~0.5d】 | generate→签名→回验→提交→approved 流程可复刻，鉴权层换 sol 的 |
| 撤单（cancel） | 【需重写】 | 旧引擎没有，新引擎若用挂单必须新写 |
| docs/GO_LIVE_CHECKLIST.md | 【需重写】 | UNCERTAIN 段与代码漂移 |

## 6. 风险与缺口

1. **测试网 vs 主网**：差异仅三处且全收在 network.ts（host / `hyperliquidChain` 字符串 / phantom source `"a"`↔`"b"`）；`signatureChainId` 与 user-signed EIP-712 domain chainId（421614）两网相同。注意 testnet 币种宇宙更小、流动性/funding 无代表性——testnet 只验签名与订单通路，不验策略。
2. **Builder Code 缺口（对 sol 商业模式是硬前置）**：旧引擎订单 wire **不带 builder 字段、无 approveBuilderFee**——它不收费。sol 成交收费模式需要：(a) 注册 builder code（官方前置条件：注册地址需 ≥100 USDC 永续账户价值）；(b) 新增 approveBuilderFee 用户签名动作；(c) order action 加 `builder:{b,f}` 字段。三样全需新实现（~1-2d），旧仓可参考的只有 user-signed EIP-712 骨架。
3. **USDC 出入金**：仓库零实现且设计上就不该有（agent trading-only 无提现权；出入金全在用户侧 HL UI/Arbitrum USDC 桥完成）。sol 的收入归集（含 frame8b 的 TRON USDT 线）须另行设计，不能指望旧引擎出金路径。
4. **撤单缺失**（见 §2）：IOC-only 策略下无影响，挂单策略下是阻塞项。
5. **K 线粒度**：只有 1h/4h/1d；paper_sim 要分钟级需扩 `candles` interval 枚举（API 支持小粒度，改动极小）。
6. **GO_LIVE_CHECKLIST 漂移**（见 §4）：按代码执行，勿按文档。
7. **无 WS/低延迟**：30s 缓存轮询对 paper/signal 足够；若 sol 要 tick 级实时价，需另行加 WS（info 端点轮询语义可平移）。

---
*本文件为 H0 帧证据，与 tradefi-frame1..8b 证据同目录。审计只读，未改动 Protocol-Bank 任何文件。*

---

## 7. 验证附言（H0 交接核验，2026-12-30 04:00 CST）

- 执行帧会话（R1–R5 同会话）对上表承重结论做落地前核验，审计正文为并行只读会话产出，未改动。
- `diff -q` 旧树 vs sol 树：`lib/trading/{hyperliquid,network,exchange}.ts` 逐字节一致——§1/§2 结论对 sol 树直接成立。
- 抽验：`metaAndAssetCtxs()` 存在（hyperliquid.ts:77，零第三方依赖，仅 import ./network）；`HYPERLIQUID_NETWORK` 单一真源 + mainnet `api.hyperliquid.xyz/info`（network.ts:47,67）；midPx/markPx 语境属实。
- H1 接线以此为准：复用 `HyperliquidClient`（30s 缓存）+ `network.ts`，价源语义沿用 `midPx ?? markPx`。
