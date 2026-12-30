# 模拟交易接口契约 v1（拟新增，非现有接口）

前缀 `/api/tradefi/v1`。先映射 `app/api/strategies`、`app/api/trading` 和已有会话，不平行另建身份系统。公开 GET 仅返回已发布资料，其他请求由服务端会话确定主体，写操作沿用项目 CSRF 防护；作者信号用限定作者/版本范围的服务凭证。禁止请求指定扣款用户、余额或收入。

## 通用约定

UTC ISO 8601；ID 为不透明字符串；金额 USDT 六位、BTC 数量八位十进制字符串，比例为整数 bps（10000=100%）；展示四舍五入不得回写。成功 `{data,requestId,asOf,mode}`，mode 为 paper、readonly 或 testnet；列表 data 为 `{items,nextCursor}`，支持 cursor、limit 1–50。错误 `{error:{code,message,retryable},requestId}`。200 查询/操作，201 创建，202 已受理待核实；400 格式、401 未认证、403 权限、404 不存在或私有、409 版本/状态/幂等冲突、422 超预算或规则拒绝、429 限流、503 上游不可用。未知提交结果只查询原单，不自动换键重发。

POST 必带 Idempotency-Key，按主体、路由、键绑定请求摘要，同键同体返回原结果，异体 409；业务去重独立于 HTTP 键。写入状态变更带 expectedVersion（创建除外），旧版本 409。所有金额必须附币种或由固定交易对确定。无数据返回 null 和 reason。

## 接口清单（字段名为契约）

| 权限与方法 | 路径和入参 | data 结果 / 特定失败 |
|---|---|---|
| 公开 GET | `/strategies?kind=rules或leader&risk=low或medium或high&minDays&maxDrawdownBps&q&window=7d或30d或90d&sort=drawdown或age或netReturn` | Strategy 列表，默认回撤升序，缺失置后，同值按 id；无匹配空列表 |
| 公开 GET | `/strategies/{id}?window=30d`、`/leaders/{id}` | Strategy + thesis,lossScenario,feeBps,curve[{at,netIndex,benchmarkIndex}],capacityRemaining；作者返回 id,displayName,verified,strategies；私有 404 |
| 作者 POST | `/strategies` 传 name,kind,thesis,lossScenario,signalSourceId；`/strategies/{id}/revisions` 传 expectedVersion,thesis,lossScenario；`/strategies/{id}/publish` 传 expectedVersion,revisionId | id,revisionId,version,status=draft或published；未核实来源 403，旧跟随不自动迁移 |
| 用户 GET | `/portfolio`、`/wallet/tron` | 前者 currency,cash,reservedCash,availableCash,equity,netPnl,dayPnl,positions[{followId,symbol,qty,mark}],fees；后者已证明归属的 address,network,token,balance,blockHeight,asOf，独立 readonly，未绑定 409 WALLET_UNBOUND，不可用 503 |
| 用户 POST | `/follows/preview` 传下方配置；`/follows` 传 previewId,acceptedTermsVersion,channelRef（可空） | 预览 previewId,expiresAt,config,termsVersion,feeBps,estimatedMaxOrderFee；确认返回 Follow；预览过期或预算变化需重算，禁止客户端改费率 |
| 用户 GET | `/follows`、`/follows/{id}` | Follow 列表或详情；详情附 openOrders,positionQty,netPnl,fees,lastSignalAt,skipReason,authorReturnBps,followerReturnBps |
| 用户 POST | `/follows/{id}/actions` 传 expectedVersion,action=pause或resume或stop，stop 必带 exit=keep或close | Follow；有未决订单返回 202，已停止不可恢复 |
| 作者 POST | `/signals` 传 signalId,revisionId,sequence,symbol,targetBps,observedAt,expiresAt | signalId,status,acceptedAt；同版本同信号不同内容 409；过期、乱序拒绝，单个用户失败不阻断其他用户 |
| 用户 GET | `/orders?followId`、`/fills?followId`、`/ledger?followId` | 列表；订单 id,signalId,followId,side,qty,filledQty,status；成交 id,orderId,qty,price,serviceFee,venueFee,at；流水 id,fillId,asset,delta,type,at |
| 收款人 GET | `/statements?period=YYYY-MM`、`/statements/{id}` | 列表或明细 id,version,period,role,currency,gross,adjustments,costs,eligible,shareBps,payable,status,batchId,entitlementId,txId；仅本人归属口径 |
| 收款人 POST | `/statements/{id}/disputes` 传 expectedVersion,reason；`/statements/{id}/claim-preview` 传 expectedVersion | 异议 id,status；测试领取预览 network,contract,token,batchId,entitlementId,recipient,amountUnits；非可领或地址不符 409。用户自行在测试钱包确认，服务端只认核实后的链回执 |

Strategy = id,name,kind,leaderId,revisionId,risk,source(backtest/paper/testnet),startedAt,days,netReturnBps,maxDrawdownBps,updatedAt。Follow = id,version,config,status,createdAt,residualQty。模拟账户用既有测试身份初始化一次，禁止刷新补款；匿名体验仅用隔离演示数据，不参与真实结算。

## 并行对接补充（v1，向后兼容）

- B2：`GET /follows/{id}` 的 data 补 `strategyId`、`strategyName`，版本沿用 `config.revisionId`，名称取跟随时版本快照。旧响应缺名称时显示策略编号或版本号。
- B3：`GET /statements/{id}` 补 `attributionMode`，取 `with_channel` 或 `direct`，按关账归属快照生成，不返回其他收款人身份。缺失时显示「归属待核对」，不能推定无渠道。
- B1：`POST /events` 是仅限已同意遥测的匿名写例外。请求 `{eventId,event,visitorId,source,strategyVersion,occurredAtUtc}`，event 使用 PRD 七类枚举；visitorId 为随机匿名 ID，source 仅允许 direct、creator、partner，版本未知可 null。沿用请求幂等键，按 eventId 去重，成功 202 `{data:{eventId,accepted:true},requestId,asOf,mode:"paper"}`；同号异体 409，非法字段 400。未同意不记录不发送，撤回清空待发队列；同意状态由服务端可验证的同意记录确认，缺失 403，不采信请求体声明。未接入同意机制时关闭采集，不阻塞跟随。该事件不得决定资金归属。

## 固定配置与状态

```json
{"revisionId":"rev-1","budget":"1000.000000","symbol":"BTC/USDT","maxOrder":"200.000000","maxPosition":"1000.000000","maxSlippageBps":30,"lossLimitBps":1000,"entry":"next_signal"}
```

仅模拟现货、无借贷、无做空。预算在创建时原子隔离，账户 availableCash=cash−reservedCash，reservedCash 包含各策略未用预算，挂单在预算内占用不再二次扣减。买入须计入费用，余额或限额不足明确跳过。目标数量=向下取整至八位的（当前跟随净资产×targetBps/10000÷参考价），减去净持仓和未决净量求差额；targetBps=0 关闭实际全部可卖数量。未决结果不明先核对。风控拦截新增风险，不阻断受控减仓；超滑点不追价。预算亏损达到阈值暂停开仓并通知，不保证止损价。

active → paused → active；active/paused → stopping → stopped。暂停撤未成交开仓单，保留持仓；恢复只接新信号。停止先确认撤单，keep 将仓位归入个人持仓，close 等待实际平仓；未知结果留 stopping，显示剩余数量。订单状态 pending/open/partial/filled/cancelled/rejected/unknown；按场所、账户、成交 ID 唯一入账，迟到成交必须对账。收益按固定预算净值变化，最大回撤为历史峰值到后续低点的最大相对跌幅；不满窗口不外推。

## 双账本对账关系（paper 账务）

- `paper_ledger.entries`（复式分录）是**余额权威**：每笔成交写入客户/清算/费收三簿，USDT 与 BTC 各自合计恒为零；`GET /portfolio` 与 `GET /follows/{id}` 的余额、费用读这条链。
- `paper_sim.journal` 是**成交/费用明细账**：每 fill 五行（BTC 客户+清算、USDT 客户+清算、fee_revenue），是月度关账（见 SETTLEMENT.md）的费用归集来源；`paper_sim.journal_valuation` 为其美元估值伴随表，汇率错只能追加冲正行（`paper_sim.journal_valuation_reversal`）。
- 两账按 fill 一一映射：`scripts/paper-reconciliation.sql` 定义的 `paper_sim.reconciliation` 视图逐笔对齐并输出 OK/缺口，`journal_balance=0` 为恒等检查。不平以分录为准核对明细，禁止回写历史行；链上台账（`tradefi_chain_txs`）同理，冲正走 `tradefi_chain_txs_reversal` 追加行。

## 固定回放

独立模拟时钟，信号均在激活后且有效期内。rev-1 序列 1 targetBps=1000，价格 100000；序列 2 targetBps=0，价格 110000。手续费 2 bps，每次成交向下取整至六位，无其他费用。断言买入 0.00100000、费用 0.020000；卖出同量、费用 0.022000；cash=equity=1009.958000，netPnl=9.958000。重复信号和成交各十次不变。改卖价为 90000 时余额 989.962000。拒单零费用；部分成交 0.00040000@100000 只扣 0.008000。此为模拟双边费，不推定外部场所现货买侧支持。分账见 [SETTLEMENT](SETTLEMENT.md)。
