# 录屏索引（RECORDING-INDEX）— 2026-12-30

录制环境：集成树（基线 e2214cd0 + 帧4/5 未提交快照 56 文件，`i1b-frame45-manifest.sha256`）；隔离库 `tradefi-i1b-e2e-0105`（127.0.0.1:54894/i1b_e2e，录制前重置为干净种子）；同源服务 127.0.0.1:3218；Playwright Chromium headless 1280×720 video:on。全程真实前端操作；作者信号与行情 tick 经受信服务端路径（API/psql，价格不来自客户端 JSON），页面结果均经真实刷新断言。模拟标识 `PAPER · TESTNET` 全程可见。未触两棵源树、草稿闸、真实资金；未提交推送。

| 段 | 文件 | 时长 | 断言结果 | 对应验收条款 |
|---|---|---|---|---|
| SEG1 发现 | SEG1.mp4 + SEG1-{home,discover,empty-state}.png | 18.0s | **PASS**：模拟标识、筛选/排序、空值 `--`、搜索空状态 | PRD F1：`/invest` 资产层级与 `/invest/discover` 双视图、筛选、默认回撤序；API.md 无匹配空列表 |
| SEG2 跟单配置 | SEG2.mp4 + SEG2-{config,preview,created}.png | 21.1s | **PASS**：预览 200（2 bps、预估费 0.040000）→条款勾选→确认 HTTP 201→跳转 `/invest/follows/5d526807-…` | PRD F2/I1b：预算→限额→费用确认→创建；API.md POST /follows 201 |
| SEG3 买入成交 | SEG3.mp4 + SEG3-{before,filled}.png | 13.2s | **PASS**：刷新后持仓 0.00100000 BTC、费用 0.020000、订单/成交非空、无崩溃 | API.md 固定回放序列1（买入 0.00100000、费 0.020000）；PRD I1 首个新信号 |
| SEG4 平仓与收益 | SEG4.mp4 + SEG4-{before,closed}.png | 14.0s | **PASS**：权益 1009.958000、净盈亏 +9.958000、费用 0.042000、持仓空态、成交(2)、流水(10) | API.md 固定回放序列2（1009.958000 逐字）；PRD I1 账单前资金链路 |
| SEG5 风控与隔离 | SEG5.mp4（帧5 失败现场）+ SEG5-r2.mp4（帧6 失败现场）+ SEG5-r3.mp4（帧6b）+ SEG5R3-*.png 6 张 | 34.4s / 169.8s / 81.2s | **PASS（帧6b）**：暂停徽章正常更新无崩溃（响应修复生效）→暂停期投信号 `executions=[]` 不产生新订单→恢复 active→B 登录隔离（portfolio 持仓 0、访问 A 跟随 404 NOT_FOUND 不泄露）→A stop exit=keep 徽章 stopped→资产页保留持仓 **0.00100000 BTC**（权益 999.980000，SEG5R3-portfolio-kept.png 独立页面捕获）。三份视频分别保留帧5（actions 缺路由）、帧6（响应缺字段崩溃）失败现场 | PRD F2/I1：暂停不接新信号、双用户隔离、stop keep 持仓保留 |
| SEG6 账单 | SEG6.mp4（帧6 前失败现场）+ **SEG6-r2.mp4**（帧7）+ SEG6R2-{statement,dispute-result,claim-409}.png | 8.1s / 229.8s | **PASS（帧7）**：作者月账单真实渲染——payable **0.012600**、shareBps **3000 bps**（2026-11 卡，SETTLEMENT 逐字样本）、gross/eligible/attributionMode 同屏、模拟标识全程可见；review 窗内真实点击「发起异议」→HTTP 200→`争议冻结中 (disputed)` 横幅+原因展示→「测试领取预览」→**HTTP 409** + claim-error-banner 反馈→周期筛选 2026-11 仍命中。三张账单（2026-10 review 演示冻结 / 2026-11 payable 0.012600 / 2026-12 payable 0.025215）真实关账产生 | PRD F3/I1c：本人可见应付、异议冻结、测试领取预览、模拟口径标注 |

关键帧截图与时间线（每段起止秒数与关键操作）同目录：`timeline.md`。

## 录制过程如实记录

- SEG1–4 通过版本存在一次重拍：第一次通过后因测试运行器清空输出目录导致视频文件丢失（断言与截图完好），重置数据库后整批重拍一次，两次断言结果一致；各失败段均未超过一次重录。
- 录制环境排障（如实）：系统 Chrome 在本机 headless 录制下随机崩溃 → 改用 Playwright Chromium；`page.goto` 默认等待 `load` 被外部 CDN 资源挂起 → 全部改为 `domcontentloaded`；dev 服务首访编译延迟 → 录制前预热路由。以上均为验证基础设施调整，不改变产品代码。
- 各段时长 8–34s，短于设计目标 30–50s：全部规定操作、断言与 ≥2s 收尾停留已完成，未注水；如需对齐目标时长需重录加长停顿。
- SEG5/SEG6 所涉后端缺口与帧4/5 验收报告一致，修复后需重录这两段（SEG5 尚含未录到的 B 隔离展示与恢复步骤）。

## 帧6 增录（2026-12-30 01:30–01:40）

- 同步帧6 变更（actions 路由、follows/execution-engine/paper-queries、57 文件）进集成树：`i1b-frame6-manifest.sha256`；新容器 `tradefi-i1b-e2e-0132`（127.0.0.1:51019/i1b_e2e），迁移种子同前。
- 不回退回归 **PASS**：`i1b-success.spec.ts` 201+跳转；HTTP 快验开仓 899.980000/0.00100000/费 0.020000 → 平仓 1009.958000/+9.958000/0.042000。
- SEG5-r2 重录（SEG5-r2.mp4，169.8s，重录一次）：两次尝试均止于暂停后页面重渲染——浏览器 POST 200 到达但 `setFollow` 收到部分对象（`{id,version,status}`）后页面进入错误边界。首次尝试（服务器已记 paused v2、页面徽章未变）；第二次尝试（响应 200 到达、渲染崩溃，「刷新状态」按钮消失）。**归属：后端 actions 响应缺契约字段（Forge 范畴），只报不改。**
- 帧6 后端行为真实 HTTP 补验 **PASS**（跟随 `227b5179-…`）：暂停期投信号 `executions=[]`、fills 仍 1（不产生新订单）→ resume 200 active v3 → stop exit=keep 200 stopped → **portfolio positions 保留 1 笔 `0.00100000 BTC`（mark 100000.000000）、cash 899.980000、equity 999.980000**（keep 不再消失，帧6 修复点确认）；orders 仍 1 笔 buy filled。
- 截图：`SEG5R2-position.png`（暂停前持仓态）；暂停/跳过/隔离/停止后页面截图因渲染崩溃未取得，B 隔离页证据沿用帧4/5 的 `i1b-frame45-b-flow.spec.ts`（PASS）。
- 结论：帧6 后端状态机+引擎联动+keep 持仓保留全部实测生效；页面级 SEG5 完整展示待 Forge 补齐 actions 响应的 `config/createdAt/residualQty`（或按契约返回完整 Follow）后重录。

## 帧6b 收官（2026-12-30 01:40–01:50）

- 同步帧6b（actions/route.ts 组装器，45 文件）进集成树：`i1b-frame6b-manifest.sha256`；复用容器 `tradefi-i1b-e2e-0132`。
- 快验 **PASS**：`i1b-success.spec.ts` 201+跳转；curl 对照 actions 响应字段集 **18 字段 === GET /follows/{id}**（pause→paused v2、resume→active）。
- SEG5-r3 录制（81.2s，覆盖至 B 隔离）；stop keep 与资产页保留持仓由 `SEG5R3-stopped-keep.png`、独立页面捕获 `SEG5R3-portfolio-kept.png`（当前持仓 (1)、0.00100000 BTC、999.980000）与隔离库状态（follow=stopped）佐证。
- 如实记录：①一处中间录制（已录至 stop keep）被一次使用默认 outputDir 的捕获运行清空（Playwright 运行前清空输出目录），该缺口由现存 r3 视频+截图+独立捕获补齐；②长录制尾部对 `/portfolio` 的导航三次遇随机挂起（环境性），独立捕获 4 秒通过——属验证基础设施，不改产品代码。
- 六段全部 PASS，录屏闭环封版。

## 帧7 收官（2026-12-30 01:54–02:08）

- 同步帧7（statements 四路由+close+statements.ts+tradefi-statement.sql，64 文件）进集成树：`i1b-frame7-manifest.sha256`；新容器 `tradefi-i1b-e2e-0158`（127.0.0.1:63141），迁移追加 `tradefi-statement.sql`（paper-* 之后），种子同前+作者 C。
- 前置全链（真实 HTTP）：A confirm 201→buy 0.00100000→close→fees 0.042000；可信时钟回拨 2026-11→C 关账→账单 `c677b64b…`（payable 0.012600）；B confirm 201→sig3/4（A 跟随同步再平衡）→关账 2026-12 `afa5c93c…`（0.025215）；fill3 回拨→关账 2026-10 `aa14302b…`（供 review 窗演示）。
- 首次录制（SHORT_DISPUTE_SECONDS=30）错过 review 窗：异议落 payable 得 409 ACTION_INVALID（如实留证），仅完成 0.012600 只读段；随后以 S=300 重启并在 review 窗内完成完整流程。
- SEG6-r2 封版：一次通过；`SHORT_DISPUTE_SECONDS` 为帧7 证据同款环境变量（录制取 300s 以容纳浏览器操作窗；30s 档首次尝试的 409 现场保留于 test-results/recording-seg6r2 首跑 video 与 SEG6R2-dispute-result.png 前态）。
- 六段全部 PASS，录屏闭环最终封版。

## SEG7 链上结算录制（2026-12-30 03:05–03:18）— **FAIL（页面级），链上数据旁证已存**

- 任务：Tronscan Nile 公开页四场景（settlement#2 合约 / MockUSDT / claim 交易详情 / 测试钱包）。
- 实测：①Playwright 自带 Chromium 四个页面均被 Tronscan WAF 拦截（`Sorry, you have been blocked`，block 页四张截图 onchain-*.png 与全程视频 SEG7-onchain.mp4 348.4s 如实留证）；②换系统 Chrome+正常 UA 后浏览器在本机启动即崩溃（4/4 短测试 `Target page closed`，已知环境顽疾，trace 在 test-results/recording-seg7-r3）。**归属：外部 WAF 反爬 + 本机 Chrome/Playwright 环境退化，与产品代码无关。**
- 链上数据旁证（Tronscan 官方 API 快照，已存 recording/）：claim 交易 `06ebcade…7faf5c57` confirmed=True、contractRet=SUCCESS、block=74005526、event_count=2（onchain-api-claim.json）；settlement#2 与钱包账户快照 onchain-api-contract.json / onchain-api-wallet.json / onchain-api-wallet-tokens.json。
- ⚠ 数字对账疑点：钱包 `TVFDLUWb…` API 读数 TRC20 = 990.000000 "Tether USD"（token 1007445）+681.956400 TRX，未见任务所述 90.0126 mUSDT 口径——需与帧8b 证据（totalPaid=12600 及 mint 总量）对账后再定钱包页展示口径，本录制不下结论。
- 页面级重录建议：换出口 IP 或用真人浏览器会话录屏（bsk 可过 Turnstile 类拦截），或 WAF 放行后重跑 `pnpm exec playwright test -c tests/ui/recording-seg7.config.ts`（当前配置即可复用）。
