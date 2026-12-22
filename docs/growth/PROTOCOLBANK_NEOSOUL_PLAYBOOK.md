# ProtocolBANKS × NeoSoul 式增长执行手册

版本：2026-12-06  
适用：ProtocolBANKS（protocolbanks.com），不是 Trust3。  
目标：把 NeoSoul 的“叙事 + 任务社群 + 高频内容 + KOC”增长机器，改造成 ProtocolBANKS 的开发者获客系统；不使用代币、空投、收益承诺或“加白/no limit”。

---

## 0. 一句话结论

ProtocolBANKS 现在不是“没人知道”，而是三个社交账号都还是占位状态：

| 渠道 | 现状（2026-12-06） | 判断 |
|---|---|---|
| X | @0xPrococolBank，6 关注，10 条帖子，最后发帖约 2026-10-21 | 账号存在，但定位还是旧的 AI trading，没有置顶、没有内容节奏 |
| Telegram | @protocolbanks，5 人 | 几乎是空群 |
| Discord | discord.gg/aBeZEsfXkH，12 人，1 在线 | 官方服务器存在，但频道/角色/内容都未运营 |
| 网站 | 产品页、sandbox、docs、MCP、pricing 都很完整 | 真正的资产在这里；社交渠道没有把人导进来 |

结论：先不要买粉、不要投广告。先把三个账号改成“可信的开发者入口”，再用产品自带的 403、sandbox、x402、Hyperliquid 做内容。

另一个关键发现：正确 handle `@0xProtocolBank` 目前是空的（X 返回 404），而现账号是 `@0xPrococolBank`（拼写少了一个 t）。账号只有 6 个关注，现在改名成本最低。建议把用户名改成 `@0xProtocolBank`，然后把网站、README、DoraHacks 全部统一；不改名也能跑，但会长期损失搜索和记忆。

---

## 1. NeoSoul 做对了什么

NeoSoul 的增长不是靠“AI 功能更强”，而是四层同时转：

1. 大叙事：Agent Economy / 开放代理经济。
2. 产品证据：NeoTrade、EvoEvo、NeoConnect、合作、CPO、线下活动。
3. 任务化社群：Questboard 绑定 X/TG/Discord，新手任务、每日任务、邀请、排行榜、角色。
4. KOC + 空投预期：KOC 分级、$15–$40/篇、社区故事、空投、交易所曝光。

它的问题也同样明显：

- 积分兑换长期不透明；
- 邀请农场严重，头部账号数千邀请；
- 空投窗口关闭后，新增用户没有下一步；
- 109K Discord 在线率约 1%；
- X 30 天下降约 13.8%，token 退潮后内容留不住人。

可复制的不是“空投”，是“让每个动作都有身份、有下一步、有可见进度”。

---

## 2. ProtocolBANKS 的定位

### 一句话

> The control plane for agent commerce.  
> One credential. One server-enforced mandate. Agents can buy, sell, pay and trade — they cannot drain the account.

### 面向谁

1. AI agent 开发者：LangChain、CrewAI、Vercel AI SDK、MCP、Eliza、Olas、Coinbase AgentKit。
2. x402 生态：卖 paid API 的团队、facilitator、Cloudflare/Coinbase 生态里的 builder。
3. Hyperliquid 交易 bot 开发者：需要 trading-only 权限、cap、allowlist、审计的人。
4. Web3 支付/金融团队：想做 agent 支付，但不想把私钥交给模型。
5. 黑客松/独立 builder：需要 30 秒能跑通的 sandbox 和可展示的 demo。

### 不做什么

- 不卖“no limit / 加白”；
- 不承诺空投、代币、收益；
- 不把“cards coming soon”说成已上线；
- 不把“escrow”说成已上线；
- 不伪造用户数、交易量、客户 logo；
- 不复制 NeoSoul 的品牌、角色名、文案和视觉。

---

## 3. 增长漏斗

```
X / TG / Discord / KOL / SEO / outbound / hackathon
        ↓
/builders（Agent Mandate Challenge）
        ↓
/sandbox（两个 key + $1 quote，无需钱包）
        ↓
第一次成功调用 / 第一张 order / 第一次 403
        ↓
提交 build → 被 featured → 进 Discord / 拿 mandate review
        ↓
design partner / paid plan / 真实交易量
```

北极星：每周完成首次成功调用（或第一张 sandbox order）的 key 数。  
不是粉丝数，不是 Discord 人数，不是 impressions。

---

## 4. X（Twitter）执行

### 4.1 账号设置

- Name：ProtocolBANKS
- Handle：优先改成 `@0xProtocolBank`（当前可用）；不改则继续 `@0xPrococolBank`
- Bio：The control plane for agent commerce. One key. Server-enforced caps. Agents buy, sell, pay, trade — never drain the account. x402 · MCP · Hyperliquid
- Location：Hong Kong
- URL：https://www.protocolbanks.com/sandbox
- 置顶：发布第一条“What we're building”thread 后手动置顶。

### 4.2 内容配比

| 类型 | 占比 | 例子 |
|---|---:|---|
| 产品证据 | 40% | 403 截图、sandbox order、x402 receipt、Hyperliquid fill、MCP tool list |
| 类别叙事 | 20% | “A prompt is not a spending limit”“Agent commerce needs delivery proof” |
| 教程/对比 | 20% | 如何 accept quote、如何设 cap、Claude/Cursor 接 MCP、x402 vs EIP-3009 |
| 社群/KOC/活动 | 10% | Build Hour、demo day、featured build、refusal board |
| 创始人/build in public | 10% | 本周 ship 了什么、哪里坏了、下一步 |

### 4.3 发布节奏

- 每天 1–2 条原创；
- 每周 2 条 thread（一条产品，一条 category/教程）；
- 每天 8–10 条高质量回复（人工，不能自动化）；
- 每周 1 次 Space / Build Hour；
- 产品更新 24 小时内发；
- 每条原创间隔至少 60 分钟，避免同作者降权。

### 4.4 前 30 天置顶 thread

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
> Cards are coming soon. Escrow is not live. We label both.

### 4.5 30 条钩子

1. Your agent can call any API. Can it safely buy one?
2. The model asked for $5,000. The server said no.
3. A prompt is not a spending limit.
4. Agents don't need another wallet. They need a mandate.
5. One key. Every rail. A cap the model can't widen.
6. The most important line in agent commerce is a 403.
7. If your agent can withdraw, it's not a trading agent. It's a liability.
8. We gave an agent a budget. It tried to exceed it. Here's the receipt.
9. Agent commerce needs delivery proof, not vibes.
10. Your agent's spend limit should live on the server, not in the system prompt.
11. x402 makes paying easy. The mandate makes it safe.
12. The order carries a termsHash. The payment carries the orderId.
13. We don't sell no-limit keys. We sell limits that hold.
14. Non-custodial means we never hold the money. It doesn't mean no controls.
15. The agent can trade. It cannot withdraw.
16. MCP gave agents tools. ProtocolBANKS gives them a budget with brakes.
17. Every refused call is a feature, not an error.
18. Your agent doesn't need a bigger context window. It needs a smaller blast radius.
19. The best agent demo is a refusal.
20. What would your agent buy if you let it? Start with $1.
21. Cards are coming. The mandate is already here.
22. An API key with no cap is a private key with extra steps.
23. Commerce is not a transfer. It has a seller, a scope and a proof.
24. Agents can already reason. The missing layer is permission.
25. One order. One payment. One receipt. No spreadsheet.
26. If your finance team can't audit it, it's not agent commerce.
27. We built the boring part: caps, allowlists, receipts, revocation.
28. The agent economy will be built on refusals, not promises.
29. Show us the cap your agent couldn't cross.
30. Ship your agent. We'll handle the brakes.

### 4.6 回复策略（人工）

每天选 5–8 条相关帖子，回复必须“加东西”：

- 一个新数据点；
- 一个具体实现细节；
- 一个礼貌的反驳；
- 一个尖锐的问题。

不要放链接、不要放 hashtag、不要“Great post!”、不要推销。X 的规则只允许作者 explicitly summoned 的回复；所以只回复开放讨论、不要批量@陌生人。自动化回复/点赞/关注会被封。

---

## 5. 创始人账号（比品牌号更重要）

NeoSoul 的可见创始人和 CPO 是增长的一部分。ProtocolBANKS 也需要一个“人”的账号：

- Everest 的个人 X 账号（如果没有，建议注册）；
- 简介写：Building the control plane for agent commerce @0xPrococolBank；
- 每周 3–5 条：产品决策、客户对话、失败、数字、为什么做这个；
- 品牌号转发/引用创始人的内容；
- 创始人去回复 x402、MCP、LangChain、Hyperliquid 的 builder，而不是只发品牌公告。

没有创始人账号，品牌号很难从 6 个关注起步。

---

## 6. Discord 运营

### 6.1 服务器结构（已上线）

```
START HERE
  start-here / rules / links / changelog / announcements

BUILD
  sandbox / general / events / api-support
  mandate-lab / agent-commerce / x402
  trading-guardrails / showcase / refusal-board

PARTNERS
  venture-partners / ecosystem-partners

Team Chat（private）
```

### 6.2 角色

- Newcomer — 加入即得
- Builder — 创建 sandbox keys
- Shipper — 完成第一张 order 或第一次真实调用
- Seller — 在 directory 发布服务
- Founding Builder — 提交 build / 被 featured
- Partner — design partner 或生态合作
- Moderator

### 6.3 新人欢迎语

> Welcome to ProtocolBANKS Builders.
>
> 1. Get two sandbox keys: protocolbanks.com/sandbox
> 2. Run the $1 quote: protocolbanks.com/docs/quickstart
> 3. Show what you built in #showcase.
> 4. Want a mandate review? Drop it in #mandate-lab.
>
> No token. No airdrop. Real API, real caps, real receipts.

### 6.4 每周固定节目

- Monday — Mandate Monday：一个 policy pattern（per-call cap、allowlist、approval threshold）。
- Wednesday — Build Hour：语音，30 分钟 demo + 30 分钟 Q&A。
- Friday — Showcase：本周最佳 build / 最佳 403。
- Monthly — Demo Day：5 个 builder，每个 5 分钟。

### 6.5 冷启动（12 人 → 100 人）

1. 先拉 10 个真实 builder，不做“空群冲刺”。
2. 每个新人必须完成 sandbox，否则只给 Newcomer。
3. 前 20 个 Builder 人工欢迎，问一句“你在建什么？”
4. 每周至少 2 条产品更新、1 条 build 展示。
5. 不做邀请竞赛，不做假在线。

---

## 7. Telegram 运营

- 定位：公告 + 快速问答 + 活动报名；深度讨论放 Discord。
- 频率：每天 1 条，最多 2 条；不要和 Discord 完全重复。
- 置顶：docs、sandbox、pricing、rules、Discord 链接。
- 角色：管理员、Builder、Support。
- 机器人：@Gavis0bot 已是管理员，可以发公告和置顶。
- 当前 5 人，先不要买粉；把 Telegram 当作“公告板”，不是增长主战场。

---

## 8. Quest / Challenge 设计

当前 MVP 已上线 `/builders`：挑战规则、四条 track、奖励、Refusal Board、FAQ 和提交入口。积分/排行榜先人工记录，自动 questboard 是下一阶段；不要为了“像 NeoSoul”而先做一个没人维护的积分系统。

### 8.1 名字

The Agent Mandate Challenge  
页面：`/builders`

### 8.2 任务与积分

| 任务 | 积分 | 目的 |
|---|---:|---|
| 关注 X | 50 | 社媒 |
| 加入 Telegram | 50 | 触达 |
| 加入 Discord | 50 | 社群 |
| 创建 sandbox keys | 100 | 激活 |
| 完成 $1 quote / order | 200 | 核心激活 |
| 触发一次 403（超 cap） | 100 | 产品理解 |
| 发布一个 service | 200 | 供给 |
| 提交一个 build | 300 | UGC |
| 推荐一个完成 sandbox 的 builder | 200 | 推荐 |

积分只用于身份和权益，不是代币，不承诺现金价值。

### 8.3 奖励

- 300 分：Builder 角色 + 进入 featured 候选；
- 600 分：30 分钟 mandate review；
- 1,000 分：Founding Builder 角色 + 网站/X feature；
- 月度前 3：Demo Day 展示 + design partner fast-track；
- 不做现金奖、不做空投、不做多级返佣。

### 8.4 The Refusal Board

每周选一个“最清晰的 403”：

- 超 per-call cap；
- 币不在 allowlist；
- 尝试 withdraw；
- vendor 不在 allowlist；
- 超过 daily cap。

要求：真实 response、真实 cap、真实 agent。禁止编造日志。  
这是 ProtocolBANKS 独有的 UGC：别人晒“我买到了”，我们晒“我被正确地拒绝了”。

### 8.5 防刷

- 同一 IP/设备/支付方式限制；
- 只算真实成功的 API 调用/order；
- 邀请只算完成 sandbox 的人；
- 人工抽查 build；
- 禁止 bot、批量小号、纯“good project”评论。

---

## 9. 30 天发布节奏（摘要）

完整逐日文案见 `docs/growth/protocolbank-30-day-calendar.md`。

### 第 1 周：重建地基

- Day 1：改 bio/name/location/url；发“What we're building”thread；置顶。
- Day 2：发“$5,000 → 403”卡片；解释 mandate。
- Day 3：sandbox 60 秒录屏；CTA /sandbox。
- Day 4：“A prompt is not a spending limit”长 thread。
- Day 5：commerce order lifecycle 图。
- Day 6：trading-only wallet 解释。
- Day 7：week 1 recap + 问 builder 想要什么。

### 第 2 周：开发者激活

- MCP 接入教程；
- Vercel AI SDK / LangChain 模板；
- x402 seller 指南；
- directory 招商；
- 发布 `/builders` challenge；
- 第一个 Build Hour。

### 第 3 周：证据与生态

- 第一个 featured build（真实提交）；
- Refusal Board 第一期；
- x402/Coinbase/Cloudflare 生态对话；
- Hyperliquid guardrail 案例；
- KOL/outbound 第一轮。

### 第 4 周：Demo Day

- 月度 Demo Day；
- 3 个 design partner 名额；
- 下月 roadmap；
- 复盘：按 activated keys，不按粉丝。

---

## 10. KOL / Outbound / 合作

### 10.1 KOL

先找 5–10 个真实 builder，不找“币圈喊单号”：

- AI agent / MCP 教程作者；
- x402 生态 builder；
- Hyperliquid 交易 bot 作者；
- LangChain/CrewAI/Vercel AI SDK 社区活跃者。

Offer：

- 免费 mandate review；
- 网站/X/Discord feature；
- 优先 design partner；
- 不发现金、不承诺收益。

DM 模板：

> Hey — we built ProtocolBANKS, one key + a server-enforced mandate for agents that buy, pay or trade. Looking for 5 builders to test the sandbox and post a real build. We'll feature it and do a free mandate review. Interested?

### 10.2 Outbound

用 `docs/growth/outbound/OUTREACH_SEQUENCE.md`，但把定价改成当前官网：

- Builder $199/mo；
- Growth $999/mo；
- Scale from $4,999/mo；
- 或 8 bps pay-as-you-go；
- 30-day pilot $299（可抵扣）。

每天 10 封第一触达，不群发。目标：agent framework、x402 seller、Hyperliquid tooling、AI agent newsletter。

### 10.3 合作

- x402 / PayAI / Coinbase CDP / Cloudflare Agents；
- LangChain / CrewAI / Vercel AI SDK / MCP 目录；
- Hyperliquid 生态工具；
- 黑客松（提供 sandbox + mandate review 作为奖品）；
- 每月 Demo Day。

---

## 11. 指标

每天看：

- X impressions / profile visits / follows；
- TG/Discord joins；
- `/builders` views；
- sandbox views → keys created；
- 第一张 order / 第一次 403；
- 首充 / design partner pipeline。

每周复盘：

- 哪条内容带来 sandbox keys；
- 哪个任务完成率最高；
- 哪个 track 转化最好（commerce / x402 / trading / MCP）；
- CAC / 首单回收；
- 7 日 / 30 日留存。

不要用粉丝数做周报的主指标。

---

## 12. 当前阻塞与解锁（按优先级）

1. X API credits 为空：发帖返回 `402 credits depleted`。  
   - 去 https://console.x.com 买 credits（按量，$0.015/条原创，带链接 $0.20/条）；
   - 首次买 credits 可能送 $20，首次 auto-recharge 可能 match 最多 $50；
   - 没有最低消费，$5 就能跑很久。
2. Telegram bot 已在群里（@Gavis0bot，管理员），可以发公告和置顶。
3. Discord bot 已在服务器（Administrator），可以发消息、建频道、管角色。
4. X handle 拼写：`@0xProtocolBank` 可用，当前是 `@0xPrococolBank`。建议现在改名；改完把网站/README/DoraHacks 统一。
5. 创始人账号：如果没有个人 X，品牌号很难冷启动。建议 Everest 开一个个人号，品牌号转发。

---

## 13. 90 天路线图

### 第 1–2 周：地基

- 改 X bio/name/url；发置顶 thread；
- `/builders` 上线；
- Discord 频道/角色/欢迎语；
- TG bot 进群；
- 10 个 seed builder；
- 30 条内容库。

### 第 3–4 周：发布

- Agent Mandate Challenge 发布；
- 每周 2 thread + 每天 1–2 帖；
- 第一个 Build Hour；
- 目标：100 sandbox keys、20 张 order、5 个 build 提交。

### 第 5–8 周：证据

- 3 个 featured build；
- Refusal Board 4 期；
- 2 个生态合作；
- 第一场 Demo Day；
- 目标：300 sandbox keys、50 张 order、10 个 design partner 线索。

### 第 9–12 周：放大

- KOC 扩到 10 人；
- 推荐计划；
- 黑客松/线下；
- 周更 changelog；
- 目标：500 sandbox keys、100 张 order、20 个付费/design partner 线索；X 3k–5k，TG+Discord 1k。

---

## 14. 风险

- 没有 token 却模仿空投 → 信任风险；
- 过度承诺“no limit/加白” → 合规/退款风险；
- 任务奖励被刷 → 预算浪费；
- KOC 只发广告 → 没转化；
- 粉丝好看但 key 不激活 → 假增长；
- 把“cards coming soon”说成 live → 信任风险；
- 自动化回复/关注 → X 封号。

---

## 15. 结论

NeoSoul 的增长机器可以拆成一句话：

> 大叙事 + 高频产品证据 + 任务化社群 + KOC 分发 + 线下触点。

ProtocolBANKS 的版本：

> Agent commerce 叙事 + 403/sandbox 证据 + Agent Mandate Challenge + builder KOC + Demo Day。

不复制它的 token，不复制它的空投，不复制它的品牌。  
复制它的节奏、身份和下一步。
