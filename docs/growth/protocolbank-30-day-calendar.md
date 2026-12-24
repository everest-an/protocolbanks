# ProtocolBANKS — 30 天 X 内容日历

开始：2026-12-07（周一）  
结束：2027-01-05（周二）  
账号：@0xPrococolBank（建议改名为 @0xProtocolBank）  
规则：每条 ≤280 字；尽量不放链接（带链接 $0.20/条，不带 $0.015/条）；链接放 thread 末条或 bio；每条原创间隔 ≥60 分钟；每天人工回复 5–8 条。

图例：`[card]` = 用 `docs/growth/pb-card/` 生成卡片；`[shot]` = 真实截图；`[thread]` = 连发；`[link]` = 含 URL。

---

## 第 1 周：重建地基

### Day 1 — 2026-12-07（周一）· 发布置顶 thread

**Thread（5 条）**

1/
> Your agent can buy, sell, trade and spend. It can never drain the account.
>
> One credential. One mandate the server enforces.
>
> That's ProtocolBANKS.

2/
> A prompt is not a spending limit.
>
> The mandate lives on the key: operations, per-call cap, daily cap, allowlist. A 403 is final for that request. The model cannot widen it.

3/
> Commerce has a shape:
>
> quote → accept → deliver proof → pay → complete
>
> The order binds seller, amount, token and termsHash. The payment carries the orderId. Delivery proof stays with the order.

4/
> Trading is trading-only.
>
> The Hyperliquid agent wallet can place and cancel orders. It cannot withdraw. Worst case is the budget you funded.

5/
> See it in 30 seconds, no wallet:
> protocolbanks.com/sandbox
>
> Two disposable keys. A live $1 quote. The real API and database.
>
> Cards are coming soon. Escrow is not live. We label both. `[link]`

**第二条（当天晚些时候）**
> The first thing to test is not a buy. It's a refusal.
>
> Set a $100 cap. Ask for $5,000. Read the 403.
>
> That's the product.

**Action**：发完手动置顶 thread；把 bio 的 URL 指到 `/sandbox`；转发到 TG/Discord。

---

### Day 2 — 12-08（周二）· 403 卡片

> The model asked for $5,000.
>
> The server said no.
>
> The money never moved. `[card]`

**第二条**
> A spend limit in a system prompt is a suggestion.
>
> A spend limit on the key is a control.
>
> Pick one.

**Asset**：`pb-card` with headline “The model asked for $5,000. The server said no.” + terminal 403.

---

### Day 3 — 12-09（周三）· Sandbox 60 秒

> Two keys. One live $1 quote. No wallet.
>
> The buyer accepts. The seller delivers. The order is written to the real database.
>
> 60 seconds: protocolbanks.com/sandbox `[link]`

**第二条**
> What the sandbox actually proves:
>
> - keys are validated by production middleware
> - quotes and orders hit PostgreSQL
> - the policy is real
> - the wallets are disposable
>
> Payment is not simulated. Never send funds to demo wallets.

**Asset**：60–90 秒 screen recording（无声音也可，配字幕）。

---

### Day 4 — 12-10（周四）· Prompt vs mandate thread

**Thread（4 条）**

1/
> A prompt injection can change what your agent wants.
>
> It should not change what your agent can spend.
>
> That's the difference between a guardrail and a suggestion.

2/
> The mandate is stored on the key:
>
> - allowed operations
> - per-call cap
> - daily cap
> - coin allowlist
>
> The server checks it before an order or payment executes.

3/
> A refused request is final for that request. The agent gets a 403, not a retry loop.
>
> No silent downgrade. No “try again with a smaller amount.” No hidden path around the cap.

4/
> This is what we mean by “the model cannot widen the mandate.”
>
> Read the API: protocolbanks.com/agent-api `[link]`

**第二条**
> If your agent can raise its own limit, you don't have a limit.
>
> You have a suggestion with good branding.

---

### Day 5 — 12-11（周五）· Commerce lifecycle

> A payment is not a commerce order.
>
> A commerce order has a seller, a scope, a delivery proof and a termsHash.
>
> The payment carries the orderId. That's the difference. `[card]`

**第二条**
> Quote → accept → deliver → pay → complete.
>
> Five states. One receipt. No spreadsheet reconciliation.

**Asset**：simple 5-step diagram card.

---

### Day 6 — 12-12（周六）· Trading-only

> A trading agent with withdrawal rights is not a trading agent.
>
> It's a wallet with a strategy.
>
> Ours can place and cancel. It cannot withdraw. `[card]`

**第二条**
> Worst case is the budget you funded, not the account.
>
> That sentence should be on every agent trading product.

---

### Day 7 — 12-13（周日）· Week 1 recap

> Week 1:
>
> - new bio and positioning
> - 403 card
> - sandbox walkthrough
> - prompt vs mandate thread
> - commerce lifecycle
>
> Next: MCP, x402, and the first builder challenge.
>
> What should we cover first?

**Action**：回复每一条评论；把本周表现最好的帖子引用转发一次。

---

## 第 2 周：开发者激活

### Day 8 — 12-14（周一）· MCP

> Claude and Cursor can already call tools.
>
> The missing piece is a budget with brakes.
>
> Connect the MCP server, read state, discover services, open an order — under the same mandate. `[link]`

**第二条**
> 23 tools. One policy.
>
> The interesting number is not 23. It's the 403 when a tool tries to cross the cap.

**Link**：`protocolbanks.com/mcp`

---

### Day 9 — 12-15（周二）· x402

> x402 makes paying for an API easy.
>
> The mandate makes it safe.
>
> An agent can pay a 402 challenge without holding a blank check. `[card]`

**第二条**
> The buyer signs. The relayer submits gas. The platform never holds the balance.
>
> Non-custodial is not a slogan. It's the payment path.

---

### Day 10 — 12-16（周三）· Builder Challenge

> The Agent Mandate Challenge is live.
>
> Build an agent that buys a service, pays an x402 endpoint, or trades inside a mandate.
>
> Best builds get featured, reviewed, and fast-tracked for a design-partner slot.
>
> protocolbanks.com/builders `[link]`

**第二条**
> No token. No airdrop. No fake volume.
>
> Distribution, a mandate review, and a real next step.

**Asset**：/builders OG card.

---

### Day 11 — 12-17（周四）· Blast radius

> Your agent doesn't need a bigger context window.
>
> It needs a smaller blast radius.
>
> Cap the call. Cap the day. Allowlist the vendor. Log the refusal.

**第二条**
> The most underrated feature in agent infrastructure is “no.”

---

### Day 12 — 12-18（周五）· Delivery proof

> “The agent paid” is not a receipt.
>
> A receipt has an order, a seller, a scope, a delivery hash and a payment bound to that order.
>
> Otherwise it's a transfer with a story. `[card]`

**第二条**
> Delivery proof is the difference between commerce and a tip.

---

### Day 13 — 12-19（周六）· Refusal Board #1

> The Refusal Board, week 1.
>
> Best 403 of the week:
>
> `403 order of $5000.00 exceeds this key's per-call cap of $100`
>
> Send yours. Real response, real cap, real agent. `[card]`

**第二条**
> We would rather feature a clean refusal than a fake volume chart.
>
> That's the whole content strategy.

---

### Day 14 — 12-20（周日）· Week 2 recap

> Week 2:
>
> - MCP
> - x402
> - Agent Mandate Challenge
> - delivery proof
> - first Refusal Board
>
> Next: LangChain, Vercel AI SDK, and the seller side.
>
> Which track should we demo live?

---

## 第 3 周：证据与生态

### Day 15 — 12-21（周一）· LangChain template

> A LangChain agent that accepts a quote, delivers an order, and pays — with a cap it cannot widen.
>
> Runnable template, no wallet for the sandbox:
> github.com/everest-an/protocol-banks---web3/tree/main/examples/agent-commerce `[link]`

**第二条**
> The template is the easy part. The policy is the product.

---

### Day 16 — 12-22（周二）· Vercel AI SDK

> Vercel AI SDK + three tools + a stop condition.
>
> The agent can discover a service, accept a quote and open an order. The server enforces the budget.
>
> Template in the repo. `[link]`

**第二条**
> Multi-step agents need multi-step limits.
>
> A per-call cap is not enough if the agent can call ten times.

---

### Day 17 — 12-23（周三）· API key vs mandate

> An API key with no cap is a private key with extra steps.
>
> A key with a server-enforced mandate is a control.
>
> The difference is one 403.

**第二条**
> “We'll add limits later” is how every agent incident starts.

---

### Day 18 — 12-24（周四）· Hyperliquid caps

> Per-order cap. Daily cap. Coin allowlist. Trading-only wallet.
>
> Four controls between a model and your Hyperliquid account.
>
> None of them live in the prompt. `[card]`

**第二条**
> A trading bot that can withdraw is a security incident waiting for a bad prompt.

---

### Day 19 — 12-25（周五）· Seller side

> Agents are buyers. Who is selling?
>
> Publish a service with a scope and a price. Agents can request a quote, accept it, pay in USDC, and keep delivery proof attached.
>
> Directory: protocolbanks.com/agent-commerce `[link]`

**第二条**
> The seller side is the missing half of every agent payment demo.

---

### Day 20 — 12-26（周六）· x402 seller

> Put an x402 paywall in front of your API.
>
> Now an agent can discover it, read the price, pay, and retry — without an account, a card, or a sales call.
>
> That's the seller pitch. `[card]`

**第二条**
> If your API is useful to agents, it should be buyable by agents.

---

### Day 21 — 12-27（周日）· Week 3 recap / featured build

> Week 3:
>
> - LangChain and Vercel templates
> - API key vs mandate
> - Hyperliquid caps
> - seller side
> - x402 paywall
>
> We're reviewing the first challenge submissions now.
>
> Want yours in the next recap? protocolbanks.com/builders `[link]`

**Note**：只有收到真实提交才写“featured build”；没有就写“we're reviewing”。

---

## 第 4 周：Demo Day

### Day 22 — 12-28（周一）· What would your agent buy

> What would your agent buy if you let it?
>
> Start with $1. A market data pack. A paid API call. A single service.
>
> Then set a $5 cap and watch what it tries next. `[link]`

**第二条**
> The first dollar is where the design problems show up.

---

### Day 23 — 12-29（周二）· Audit trail

> Every decision needs a receipt.
>
> Which key. Which operation. Which cap. Which order. Which refusal.
>
> If your finance team can't audit it, it's not agent commerce. `[card]`

**第二条**
> Audit is not a dashboard. It's the ability to answer “why did this move?” six months later.

---

### Day 24 — 12-30（周三）· Non-custodial

> Non-custodial does not mean no controls.
>
> It means we never hold the money, and the agent never holds the account.
>
> The mandate sits in the middle. `[card]`

**第二条**
> “Who holds the funds?” is the first question every serious buyer asks.
>
> Answer it before the demo.

---

### Day 25 — 12-31（周四）· MCP tools

> The MCP server exposes the boring, useful surface:
>
> discover services, create a quote, accept it, record delivery, list orders, read reputation.
>
> The interesting part is the 403 at the edge. `[link]`

**第二条**
> Tools are easy. Permission is hard.

---

### Day 26 — 2027-01-01（周五）· Finance test

> If your finance team can't audit it, it's not agent commerce.
>
> If your security team can't revoke it, it's not a control.
>
> If your agent can widen it, it's not a mandate.

**第二条**
> New year, same rule: the model proposes, the server disposes.

---

### Day 27 — 01-02（周六）· Refusal Board #2

> Refusal Board #2.
>
> This week's pattern: the agent retried with a smaller amount after a 403.
>
> The server still said no, because the key's daily cap was already hit.
>
> Send your best refusal. `[card]`

**第二条**
> A cap that only works once is not a cap.

---

### Day 28 — 01-03（周日）· Demo Day announcement

> First ProtocolBANKS Demo Day: Friday, 5 builders, 5 minutes each.
>
> Commerce, x402, trading guardrails, MCP.
>
> No pitch decks. Working demos and one refusal.
>
> Apply: protocolbanks.com/builders `[link]`

**第二条**
> We're looking for working agents, not narratives.

---

### Day 29 — 01-04（周一）· Demo Day recap

> Demo Day recap:
>
> - what shipped
> - what broke
> - which cap caught it
> - who is going live next
>
> Write-up tomorrow. `[card]`

**Note**：只在活动真实发生后发；否则改成“Demo Day tomorrow”。

---

### Day 30 — 01-05（周二）· Month recap

> 30 days:
>
> - new positioning
> - 403 content engine
> - sandbox walkthroughs
> - MCP, x402, Hyperliquid
> - Agent Mandate Challenge
> - first builders
>
> Next: more builds, more refusals, fewer promises.
>
> Start here: protocolbanks.com/sandbox `[link]`

---

## 每周固定动作

| 时间 | 动作 |
|---|---|
| 周一 | Mandate Monday：一个 policy pattern |
| 周二 | 教程 / 模板 |
| 周三 | Build Hour（Discord 语音） |
| 周四 | 生态 / 合作 |
| 周五 | Showcase / Refusal Board |
| 周六 | 轻量互动 / meme |
| 周日 | 周复盘 + 问问题 |

## 回复/引用目标（人工，不自动）

- x402 / Coinbase Developer Platform / Cloudflare Agents 的 builder；
- LangChain / CrewAI / Vercel AI SDK / MCP 的教程作者；
- Hyperliquid 生态的 bot 作者；
- 发“agent payments”“agent commerce”“MCP payments”真实问题的人。

回复规则：加一个新数据点、一个实现细节、一个礼貌反驳或一个尖锐问题。不要放链接、不要 hashtag、不要“Great post!”。

## 资产清单

- 403 卡片（Day 2、13、27）
- commerce lifecycle 图（Day 5）
- trading-only 图（Day 6、18）
- MCP 截图（Day 8）
- x402 流程图（Day 9、20）
- /builders OG 图（Day 10）
- delivery proof 图（Day 12）
- audit trail 图（Day 23）
- 60–90 秒 sandbox 录屏（Day 3）

## 发布前检查

- [ ] 没有“no limit / 加白 / 空投 / 保证收益”
- [ ] 没有把 cards/escrow 说成已上线
- [ ] 没有编造用户数、交易量、客户
- [ ] 链接只在必要处，优先 bio/thread 末条
- [ ] 每条 ≤280 字
- [ ] 发完 30 分钟内回复评论
