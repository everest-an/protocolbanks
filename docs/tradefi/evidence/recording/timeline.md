# I1b 分环节录屏时间线 — 2026-12-30

环境：集成树帧4/5 快照；隔离容器 `tradefi-i1b-e2e-0105`（127.0.0.1:54894/i1b_e2e）；同源服务 127.0.0.1:3218（`NEXT_PUBLIC_TRADEFI_MOCK_ADAPTER=false`）；Playwright Chromium headless 1280×720，video on。录制前数据库重置为干净种子（A/B 预算各 1000、策略 1111…/版本 2222…、tick 100000、无信号无跟随）。

标注：t 为该段视频内的近似偏移秒数（来自测试内打点）。

## SEG1 发现（SEG1.mp4，18.0s；目标约 40s）
- 0.0 开始（未登录，无会话 cookie）
- 0–4.4 `/invest` 首页：`PAPER · TESTNET` 常驻标识可见 → SEG1-home.png
- 4.4–10.8 `/invest/discover` 广场：策略卡片含空值指标 `--`，筛选（风险/时长/回撤/窗口/排序）齐全 → SEG1-discover.png
- 10.8–13.7 搜索 `zzz-not-exist` → 空状态组件 → SEG1-empty-state.png
- 13.7–18.0 点重置恢复列表，画面停留 ≥2.5s

## SEG2 跟单配置（SEG2.mp4，21.1s；目标约 50s）
- 0–6.8 用户 A 会话进入 `/invest/strategies/11111111-…`，预算填 `1000.000000` → SEG2-config.png
- 6.8–12.8 点预览：HTTP 200，面板显示费率 2 bps、预估最大单笔费 0.040000 USDT → SEG2-preview.png
- 12.8–18.6 勾选条款 → 确认：HTTP **201**，`data.id=5d526807-7dd1-4f42-80da-dad892b279ce`，自动跳转 `/invest/follows/{id}`，徽章 active → SEG2-created.png
- 18.6–21.1 停留 ≥2.5s

## SEG3 买入成交（SEG3.mp4，13.2s；目标约 45s）
- 0–5.0 A 打开跟随详情：持仓 0.00000000 BTC、订单/成交为空 → SEG3-before.png
- ≈5–8 作者会话经受信 API 投开仓信号 `seg3-open-1`（targetBps=1000@tick100000，HTTP 200 accepted；价格不来自客户端 JSON）
- 8–10.6 页面点「刷新状态」：持仓 0.00100000 BTC、费用 0.020000、订单/成交明细非空，无崩溃 → SEG3-filled.png
- 10.6–13.2 停留 ≥2.5s

## SEG4 平仓与收益（SEG4.mp4，14.0s；目标约 45s）
- 0–6.4 A 打开 `/invest/portfolio`：平仓前权益 999.980000 → SEG4-before.png
- ≈6–9 受信路径推 tick 110000 并投平仓信号 `seg4-close-2`（targetBps=0，HTTP 200）
- 9–11.6 点「刷新账本」：权益 1009.958000、净盈亏 +9.958000、累计费用 0.042000、当前持仓 (0)、实际成交 (2)、资金流水 (10) → SEG4-closed.png
- 11.6–14.0 停留 ≥2.5s

## SEG5 风控与隔离（SEG5.mp4，34.4s）— **FAIL**
- 0–3 A 打开跟随详情（active）
- 3 点「暂停跟单」→ 徽章 30 秒内保持「运行中 (active)」，出现操作错误提示
- 根因：`POST /follows/{id}/actions` 路由未在后端交付（路由清单已核，无 actions 文件）→ **归属：后端（Forge 范畴）**；按规则不重录，失败现场即本视频
- 未到达环节内后续步骤（B 隔离展示、恢复）；B 隔离的 API 层证据见帧4/5 复验报告（B positions 空、查 A 跟随 404）与 `tests/ui/i1b-frame45-b-flow.spec.ts`

## SEG6 账单（SEG6.mp4，8.1s；目标约 30s）
- 0–4 A 打开 `/invest/statements`：页面正常渲染壳与模拟标识，账单数据区无内容（无 statements 接口交付）→ SEG6-statements.png
- 4–8.1 停留 ≥2.5s；脚本无硬断言，账单数据缺失 → 标 **FAIL（后端未交付 /statements）**

## 时长偏差说明
各段实际时长 8–34s，短于设计的约 30–50s：所有规定操作、断言与 ≥2s 收尾停留均完成，未注水等待。如需凑足目标时长可在后续重录中加长停顿。


## SEG5-r2 增录（SEG5-r2.mp4，169.8s；帧6 后重录一次）
- 0–约30s：A 确认跟随 201→跳转；投开仓信号→刷新后持仓 0.00100000 BTC（SEG5R2-position.png）
- 约30–60s：点暂停→POST /actions 200，但页面因响应缺 config/createdAt/residualQty 重渲染崩溃（错误边界）——两次尝试同一处失败，归属后端响应形状
- 后端补验（非视频，真实 HTTP）：暂停期信号 executions=[]、fills 仍 1 → resume active v3 → stop keep stopped → portfolio 保留 0.00100000 BTC（权益 999.980000）
- 视频 POST 200 后画面即错误边界现场，保留作归属证据

## SEG5-r3（SEG5-r3.mp4，81.2s；帧6b 后重录）
- 0–约18s：A 确认 201→跳转→投开仓信号→持仓 0.00100000 BTC（SEG5R3-position.png）
- 约18–34s：暂停→徽章 paused（帧6b 响应修复，无崩溃）→投信号 executions=[] 无新订单（SEG5R3-paused/signal-skipped.png）
- 约34–50s：恢复 active→切 B：portfolio 持仓 (0)/成交 (0)、访问 A 跟随 404（SEG5R3-b-isolated.png）
- 约50–81s：回切 A→stop exit=keep→徽章 stopped（本次录像止于回切加载挂起前；stop keep 画面见 SEG5R3-stopped-keep.png，资产页保留持仓见 SEG5R3-portfolio-kept.png 独立捕获）

## SEG6-r2（SEG6-r2.mp4，229.8s；帧7 后重录）
- 0–约10s：作者 C 打开 /invest/statements（周期=全部）：三张真实关账账单同屏；2026-11 卡 payable 0.012600、3000 bps、gross 0.042000、模拟标识（SEG6R2-statement.png）
- 约10–190s：轮询等待 2026-10 账单 `aa14302b…` 由 pending 进入 review（S=300：pending 150s→review 150s）
- 约190–210s：点「发起异议」→填原因→提交→HTTP 200→`dispute-success-banner`+卡片`争议冻结中 (disputed)`（SEG6R2-dispute-result.png）
- 约210–220s：点「测试领取预览」→HTTP **409**→`claim-error-banner`（SEG6R2-claim-409.png）
- 约220–229.8s：周期筛选切 2026-11 仍显示 0.012600，停留 ≥2.5s
