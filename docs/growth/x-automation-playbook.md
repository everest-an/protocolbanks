# ProtocolBANKS X 自动化运营手册

版本：2026-12-22  
账号：[@0xPrococolBank](https://x.com/0xPrococolBank)（ProtocolBANKS）  
约束：**不走 X API**；使用已登录的浏览器会话（in-app browser）自动发帖。  
风险提示：X 的规则禁止非 API 的浏览器自动化、自动点赞/关注、AI 自动回复等；被检测到可能导致限流或封号。下面的方案把量压到最低、尽量像人、并保留人工审核开关。不要把它当成“保证涨粉”的机器。

---

## 0. 目标

- 主指标：**profile visits → /sandbox 点击 → sandbox keys → 首次调用**。
- 次指标：关注、每条帖子的曝光/互动、收藏、回复质量。
- 不是主指标：发帖数量、粉丝数本身。

---

## 1. 账号定位

> The control plane for agent commerce.  
> One key. Server-enforced mandate. Agents can buy, sell, pay and trade — never drain the account.

人设：
- 懂技术的 builder，不是喊单号；
- 说话短、具体、有点冷幽默；
- 敢说“不”：403 是 feature；
- 不卖 no-limit，不承诺收益，不发币/空投；
- 不复制同行文案，只学习结构、节奏和选题。

---

## 2. 同行参考（学什么，不抄什么）

| 账号 | 学什么 | 不学什么 |
|---|---|---|
| Coinbase Developer Platform | 把新协议/新能力讲成开发者能立刻试的东西；短句 + 代码/截图 | 不复制活动话术、不蹭其品牌 |
| Cloudflare Developers | 用“可靠性/边缘/默认安全”的工程语言讲基础设施 | 不装成基础设施大厂 |
| LangChain | 教程、模板、build-in-public，给 builder 可复制路径 | 不发泛泛的“AI 改变世界” |
| Vercel | 极简视觉、产品即证据、发布节奏 | 不模仿其视觉识别 |
| Hyperliquid | 交易原语、数据、风险；直接给数字 | 不喊单、不预测价格 |
| Base | 生态叙事 + 开发者活动 + 低门槛入口 | 不写空洞生态口号 |
| Anthropic / Claude | 具体能力 + 使用边界 + 安全讨论 | 不冒充官方 |

**可复用的 format：**
1. 反常识 hook（“The model asked. The server said no.”）
2. 一行事实 + 一条代码/命令 + 一个问题
3. 对比型（系统提示 vs 服务端 mandate）
4. 小实验/真实截图（403、sandbox order、MCP tools）
5. 每周 recap / Refusal Board
6. 轻量 meme：把 agent 拟人化，但不尬

---

## 3. 内容公式（来自 `X-PLAYBOOK.md`）

1. 前 8 个词给出具体主张；前 10 个词点名话题。
2. 具体名词：x402、EIP-3009、MCP、USDC、Hyperliquid、Claude、Cursor、LangChain、Vercel AI SDK。
3. 2–4 行读者价值 + 1 行证据/数字 + 1 行 CTA 或问题。
4. ≤280 字；主帖不放 URL；**每条原创推必须有 1–2 个相关 hashtag（用户要求，勿遗漏）**；≤1 个 emoji。
5. 黑名单：`It's not X, it's Y`、`No X, no Y`、`The result?`、`game-changer`、`unlock`、`revolutionary`、`supercharge`、`let's dive in`。
6. 不编造用户/收入/交易量；不说 cards/escrow 已上线；不说 no-limit/加白/空投/收益。

### 内容支柱（轮换）

| 支柱 | 占比 | 作用 |
|---|---:|---|
| Mandate / 403 | 25% | 核心差异化 |
| Commerce order / delivery proof | 15% | 解释 agent commerce |
| x402 / EIP-3009 / payments | 15% | 开发者痛点 |
| Trading-only / Hyperliquid | 15% | 现有用户与风险控制 |
| MCP / 教程 / 模板 | 15% | 可执行、被收藏 |
| Builder / Refusal Board / 社区 | 10% | UGC 与身份 |
| 轻量文化/互动 | 5% | 人味，不尬 |

### 发布节奏

- **每天 1 条原创**（起步阶段），表现好再增加到 1–2 条；
- **每周 1 条 thread**（周二/周四）；
- **每周 1 条图片/卡片**（403 / commerce / trading-only / audit）；
- **每天 1 次轻量转发/回复**（见第 4 节）；
- 同一作者两条原创间隔 ≥60 分钟，最好 2–3 小时。

---

## 4. 转发 / 评论 / 浏览（养号与互动）

### 4.1 转发（Repost）

- 每天最多 **1 条**，只转与 agent payments / x402 / MCP / AI agents / Hyperliquid 相关的真实内容；
- 优先：生态伙伴、开发者工具、builder 的真实进展；
- 不转：喊单、空投、meme 币、竞品广告、政治/争议；
- 不批量转发；不连续转同一账号。

### 4.2 评论/回复（Reply）

X 规则上，AI 自动回复需要授权，自动回复陌生人限制很严；**最容易出事的就是这里**。建议两种模式：

- **安全模式（默认）**：自动浏览 home/notifications，挑 1–3 条值得回的帖子，生成回复草稿发到你的 Telegram/笔记，**人工点发**。
- **自动模式（用户明确要求时）**：每天最多 1 条回复，只回：
  - 我们关注的小/中账号；
  - 对方在问真实问题（不是广告）；
  - 回复必须加东西：一个数据点、一个实现细节、一个礼貌反驳或一个尖锐问题；
  - 不放链接、不放 hashtag、不推销、不说“Great post”、不复读；
  - 宁可 0 条，也不发垃圾回复。

### 4.3 浏览（Browse / 养号）

- 每天 2–3 次，每次 2–4 分钟；
- 打开 home、notifications、2–3 个相关账号/帖子；
- 随机停顿、滚动、点开 1–2 条；
- 不批量点赞、不批量关注/取关、不群发 DM；
- **浏览本身不会直接“提高权重”**；真正的权重来自原创质量、真实互动、点击主页/链接、停留时长和关注转化。浏览只是让账号像正常人、顺便找选题。

### 4.4 不做的动作

- ❌ 自动关注/取关/点赞/私信
- ❌ 复制粘贴同一回复
- ❌ 高频发帖（>3 条/天）
- ❌ 链接轰炸、hashtag 堆砌
- ❌ 在别人帖下硬广
- ❌ 用小号刷互动

---

## 5. 发布时间随机化

- 时区：Asia/Hong_Kong (UTC+8)；
- 上午窗口：09:05–11:20；
- 晚间窗口：18:30–21:50；
- 每天由 planner 在窗口内随机取时间，创建当天的一次性任务；
- 相邻两天时间不固定；避免每天同一分钟发帖；
- 周末可只发 1 条或跳过，保持人味。

---

## 6. 自动化架构

```
OpenCode automation planner (00:05 HK, code)
   ├─ 随机取上午/晚间时间
   ├─ 创建当天 at 任务（prompt → 当前 session）
   └─ 记录 state，避免重复
        ↓
每日任务（prompt，session = 当前 session）
   ├─ 运行 x-daily-content.mjs（DeepSeek，本地 key）
   ├─ 读取 out/daily-YYYY-MM-DD.json
   ├─ 打开 in-app browser → x.com/compose/post
   ├─ 确认 composer 显示 ProtocolBANKS
   ├─ 填文案 → Post → 等 “Your post was sent”
   ├─ 记录 URL / 时间 / 文本 到 out/x-posted-state.json
   └─ 可选：转发 1 条 + 浏览 2 分钟（不自动点赞/关注）
        ↓
互动任务（可选，3x/week）
   ├─ 浏览 home / notifications
   ├─ 挑 1 条相关帖 → repost
   ├─ 生成 1 条回复草稿（安全模式：发 Telegram 待人工确认）
   └─ 记录到 out/x-engagement-state.json
```

### 6.1 内容生成器

`docs/growth/x-agent/x-daily-content.mjs`

- 使用 `.env.local` 的 DeepSeek key（`deepseek-chat`；OpenRouter 余额不足）；
- 按支柱轮换，生成 3 个候选，输出 `out/daily-YYYY-MM-DD.json`；
- 状态 `out/x-daily-state.json` 记录最近 60 条，避免重复；
- 手动测试：

```powershell
cd "E:\Protocol Bank\docs\growth\x-agent"
$env:NODE_USE_ENV_PROXY="1"; $env:HTTPS_PROXY="http://127.0.0.1:9674"; $env:HTTP_PROXY="http://127.0.0.1:9674"
node x-daily-content.mjs --dry-run --date 2026-12-22
```

### 6.2 浏览器发帖

- 不走 X API；
- 用 in-app browser 的已登录会话（`@0xPrococolBank`，ProtocolBANKS）；
- 新开标签 → `https://x.com/compose/post`，确认 composer 显示 `ProtocolBANKS`；
- 填文案 → 确认文案至少含 1 个 `#` hashtag（没有就在末尾补相关 tag）→ 点 Post → 等待 `Your post was sent`；
- 若出现登录/2FA/异常验证：停止并通知用户，不重试循环。

### 6.3 状态与文件

| 文件 | 作用 |
|---|---|
| `out/daily-YYYY-MM-DD.json` | 当天候选与选中文案 |
| `out/x-daily-state.json` | 最近发布与支柱使用次数 |
| `out/x-posted-state.json` | 已发记录（日期、URL、文本、时间） |
| `out/x-engagement-state.json` | 转发/回复/浏览记录 |
| `.private/x-protocolbanks-password.txt` | X 登录凭据（仅本地，不上传） |

### 6.4 手动暂停

- 在 OpenCode automation 列表暂停/删除 `ProtocolBANKS X ...` 任务；
- 或让 agent “pause X automation”。

---

## 7. 涨粉 / 养号 SOP

1. **Profile 完整**：头像、banner、bio 关键词、置顶帖（已做）。
2. **原创为王**：每天 1 条；宁可少，不要水。
3. **回复优先**：去 5–10 个 agent/MCP/x402/Hyperliquid 的小/中账号下留真正有用的回复（比发帖更快涨粉）。
4. **媒体**：403 卡片、sandbox 截图、MCP 截图、短视频；每 2–3 条至少 1 条带图。
5. **Thread**：每周 1 条，讲清一个概念（mandate / commerce / trading-only / x402），结尾 CTA。
6. **引用转发**：看到生态新闻，用手动 quote 加自己的观点（不要复制官方文案）。
7. **跨平台导流**：Discord/TG 置顶 X 链接；网站 footer 已有 X；/builders 页面可加 “Follow on X”。
8. **合作**：找 3–5 个 builder/KOC 做互推或共同 Space；比买粉有效。
9. **数据复盘**：每周看“哪条带来 profile visits / sandbox keys”，而不是只看 likes。
10. **不要**：买粉、刷赞、批量关注、复制同行、发空投/收益承诺。

---

## 8. 指标

每日：
- 发帖数（1）
- 曝光 / 互动 / 收藏 / 回复
- profile visits
- 新增关注
- `/sandbox?ref=x` 访问与 keys created

每周：
- 最佳帖（按 profile visits / sandbox clicks）
- 最差帖 → 停掉对应支柱
- 回复质量 / 被回复率
- 关注转化率
- 是否触发 X 风控/验证

---

## 9. 风险与边界

- X 明确禁止非 API 自动化、自动点赞/关注、AI 自动回复；本方案是**低量浏览器自动化**，仍有封号/限流风险；
- 不自动关注/取关、不自动点赞、不群发 DM；
- 回复优先“草稿 + 人工确认”；
- 任何登录/2FA/验证码/异常页面：立即停，通知用户；
- 不发布未经证实的数字，不把 cards/escrow 说成 live，不承诺收益/空投；
- 出现限流或警告：暂停 48–72 小时，只做人工回复。

---

## 10. 当前状态（2026-12-22）

- X 账号已登录 in-app browser，当前 active 账号为 ProtocolBANKS @0xPrococolBank；
- 已发并置顶 launch 视频：https://x.com/0xPrococolBank/status/2135074809998610701
- 内容生成器已测试可用（DeepSeek `deepseek-chat`）；
- 每日发帖：`PB X daily planner (00:05 HK)`（每天随机 09:05–11:20 发 1 条；周一/三/五/日随机 14:30–17:30 互动）；
- 每周长文：`PB X weekly article planner (Mon 00:10 HK)`（随机排周三 21:00–23:30 发一篇 X Article；研究爆款 → 选新主题 → 做图 → 发布）；
- 互动：最多 1 repost + 1 回复草稿发 TG 待确认，不自动点赞/关注。

## 11. 每周长文（X Article）

- 模板与操作细节：`docs/growth/x-article-playbook.md`
- 已发布 Article 01：`docs/growth/article-01/article.md`
  https://x.com/0xPrococolBank/status/2135134398114882018
- 主题池：$1 实验、Try to drain my own agent、MCP needs a budget、receipt is not a payment、x402 seller 教程、trading-only 权限、refusal logs、agent cards、open client/closed core、agent spending limits。
- 形式：1000–1800 字 + 封面 + 6–8 张 1200×675 内文图；标题带数字和 `(Full Setup)`；必须有真实 sandbox/API 数据或明确标注 “policy behavior”；结尾 “What this doesn't prove”。
- 发布：只走 in-app browser 的 X Article 编辑器，不走 API；代码块里不要放 URL（会触发保存 403），命令/结果放图里。

---

## 12. 社群增长引擎（2026-12-22 上线）

借鉴 NeoSoul 的“身份 + 任务 + 等级 + 连续打卡 + KOC + 内容分发”，去掉 token / 空投 / 被动收益 / 多级返佣 / 刷量。

| 部件 | 落地位置 | 规则 |
|---|---|---|
| Questboard | `builders` 页面 `#quests` + Discord `#quests` + TG 每日任务 | 新手 6 项 + 每日 4 项；积分只代表声誉，无 token/空投/现金/被动收益；Season 1 人工核对。 |
| Builder Ladder | `builders#ladder` + Discord 角色 | Builder → Shipper → Refuser → Founding Builder；人工发角色。 |
| 21-Day Builder Streak | `builders#streak` | 2027 Jan–Jul 七个月度 Mandate Badge；每天 3+ 条有效 Discord 消息、每月 21 天；人工抽查。 |
| Builder Path (KOC) | `builders#koc` + Discord `#koc` | Builder Lv1 / Shipper Lv2 / Founding Builder Lv3；每两周最多奖励 1–2 篇；原创、tag `@0xPrococolBank`；奖励是曝光/评审/权限。 |
| Weekly Community Picks | 每周五 18:00 HK 自动化 | 只从最近 7 天真实 `#showcase` / `#refusal-board` / `#koc` 提交里选 1 build + 1 refusal；没有真实提交就不发；不编造。 |
| Daily quest + X raid | 每天 11:45 HK 自动化 | 发 Discord `#quests` + Telegram；每日签到 + 当日任务 + 最新 X 帖链接（人工转发/回复，不自动刷）。 |

相关文件：
- 拆解与规则：`docs/growth/neosoul-community-promotion.md`
- 频道/消息/自动化状态：`docs/growth/community-status.md`
- 脚本：`.private/apply-community-hub.mjs`、`.private/post-daily-quest.mjs`
- 官网：https://www.protocolbanks.com/builders（`#quests` / `#ladder` / `#streak` / `#koc`）
