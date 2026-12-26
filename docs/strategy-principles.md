# 策略与赛马原则（Quant & Competition Principles）

> 来源：复兴科技 / 大奖章基金的核心教训 + 本仓库赛马（model competition）与验证流水线暴露的问题。
> 适用：`lib/strategies/*`、`lib/trading/*`、`lib/__tests__/*`，以及所有策略研究与晋升决策。
> 最后更新：2026-12-26

## 0. 一句话

真正的护城河不是找到一个公式，而是建立一条**持续生产、验证、淘汰微弱统计优势的流水线**：
数据 → 假设 → 样本外验证 → 成本/容量压力 → 纸上前瞻 → 影子 → 极小实盘，每一步 fail-closed（默认拒绝）。

## 1. 不可动摇的原则

1. **微弱优势 × 复利**：不追求单次暴利；单笔期望只有几个 bp 也要能重复。
   回测必须先扣成本（fee + slippage + funding），再谈收益。
2. **样本外才算证据**：任何训练集/全样本上的好看数字只是假设。
   walk-forward 或 paper-forward 为负 = 不可部署，不找理由。
3. **多重检验要记账**：每试一个变体就是一次下注；试得越多，偶然“显著”越容易。
   必须用全局 trial registry + Deflated Sharpe / PBO / 检验校正，而不是单次 Bonferroni。
4. **留出真正的 holdout**：最后 6–12 个月锁死，任何人不得边看边调参。
5. **成本、滑点、资金费率、容量决定生死**：回测与 paper 账本必须同一套成本模型；
   2× 成本压力下仍为正才算过门槛。
6. **人类只设计与审查，不临场干预**：规则冻结后再跑；不为短期盈亏改参数。
7. **规模是优势的敌人**：每个策略都要做容量研究（资金规模 vs 收益衰减）；
   容量未知的策略不能碰大资金。
8. **单一信号永远不够**：护城河在组合层（相关性感知、等波动/风险预算、单策略与单币上限）。
9. **失败要公开、要留档**：负结果写进 `docs/` 与研究记录，避免反复试同一个死胡同。
10. **晋升必须过门**：paper 成绩不是验证；短纸面连胜只是“进入观察”，不是“可以上真钱”。

## 2. 赛马（model competition）硬规则

| 规则 | 说明 |
|---|---|
| 同一发令枪 | 同批席位同一时间开赛；不同窗口的成绩不可直接比较 |
| 基准与对照 | 必须对比 BTC 买入持有（`benchmarkReturnPct`）与现金（0%）；跑不过现金的不得排前 |
| 排名口径 | `rankScore = 超额收益 ÷ max(1, 最大回撤%)`；`returnPct` 仅作展示 |
| 样本门槛 | 少于 `MIN_RANKED_TRADES`（5）笔平仓的席位不参与排名（显示 “—”）；fallback 席位不参与排名、不可晋升 |
| 成本同口径 | paper 账本：fee 0.045% + slippage 0.05%/边 + **按小时计提 funding**（与 v2 回测一致） |
| 净利口径 | `TradeRecord.pnl` 已扣手续费与 funding；排行榜 `netPnl` 不再二次扣 fee；`fees` 为往返手续费（开仓 + 平仓） |
| 晋升门槛 | eligible = active + 非 fallback + **≥30 天**（`MIN_PROMOTION_DAYS`）+ **≥20 笔**（`MIN_PROMOTION_TRADES`）+ 收益>0 + 回撤≤10% + **2× 费用压力 + 估算业绩费后仍为正**（`netPnl − fees − estimatedFee > 0`，暴露为 `stressNetPnlAfterFee`）；仍只是晋升到人工审核 |
| live pilot | 必须 `validation_status ∈ {provisional, validated}`；**不接受 paper-gate waiver**（短纸面连胜直通 $10 真钱的豁免已删除） |
| 席位参数 | LLM 只允许在既有 family 的参数范围内提案（服务端 clamp）；fallback 参数不参与排名 |

## 3. 验证流水线（对齐 `docs/strategy-validation-v2.md`）

- v2：Gate 730d 2h 跨场所代理；**前 550 天做 90/30/30 walk-forward，最后 180 天为 locked holdout**；成本 0.045% + 0.05%
- 多重检验：全局 trial registry（`strategy_trials`，指纹去重）+ **adjusted p < 0.1** + **Deflated Sharpe ≥ 0.9**（PBO 函数已就绪，尚未设为硬门槛）
- 1h：Gate 400d 精确 1h，最多 `provisional`；同样走 registry + adjusted p + DSR
- 状态：`unvalidated` → `provisional` → `validated`（同一场所 paper-forward 才能升级）；`failed` 不可部署
- paper-forward 门槛（`docs/paper-forward-framework.md`）：同场所 ≥30 天 & ≥20 笔、正净利、2× 成本压力为正、
  严格 walk-forward OOS 为正、DD ≤ 15%、无单笔 / 单 regime 主导
- 已落地：全局 trial registry（v2 / 1h / tournament 三条协议均登记）、Deflated Sharpe / PBO 统计（`lib/strategies/stats.ts`）、
  locked holdout（`lib/strategies/holdout.ts`，180 天）、adjusted-p 真正进门禁、晋升门槛 30 天 / 20 笔 / 2× 费用压力、
  holdout 一次性 API + 审计行（`POST /api/strategies/holdout`）、容量曲线（`lib/strategies/capacity.ts`）、
  **PBO 已进硬门槛**（v2 / 1h，`pbo ≤ 0.5`，variant × fold 测试收益矩阵）、**regime 滞后标签**（`classifyWindowLagged` /
  `regimesLagged`，无未来函数）、**LLM 席位假设 + 置信度 + Brier 校准度 + 7 天重提案**（`modelCalibration` / `reproposeStaleSeats`）、
  **cross-sectional 运行时支持**（`lib/trading/cross-sectional-runtime.ts`；`TradingAgent.rebalanceCrossSectional` 按 rebalance 时钟
  平旧腿、开新多空腿；curated 候选 `runtime_supported = true`）
- 已知缺口（待补）：funding 维度进 v2（Gate 免费 funding 历史不足，需归档/付费数据）、
  组合层的相关性感知分配（当前横截面为等名义腿 + 单账户 `maxPositions` 约束，尚无相关性矩阵 / 风险预算）

## 4. 对外口径

- 回测 / 模拟数字不得与实盘混写；夏普、波动、回撤必须注明频率与是否扣成本。
- 图表（如 Maxx 2020–2026）在通过审计前只能作为内部研究记录，不得作为投资者 track record。
  必须回答：数据来源、成本 / 滑点 / funding、是否 walk-forward、总试验次数、回撤口径（日 / 月 / 盘中）、
  利润集中度（去掉最好 10% 月份剩多少）、对 BTC 的 beta / alpha、容量。
- 公共 track record 只写 live 账户的真实闭合交易；paper / 模拟曲线不得进入同一张图。
- 未经审计的“高收益 + 极低回撤”曲线，第一反应是审计，不是庆祝。

## 5. 改动记录（2026-12-26，P0 修复）

- `lib/trading/agent.ts` + `lib/trading/risk.ts`：paper tick 按小时计提 funding（`fundingAccrualUsd`），
  与 backtest 的 `-side * notional * funding` 同式；默认 fee 对齐为 0.045%。
- `lib/trading/db-store.ts`：`tradeRecord.fees` 不再把开仓 fee 重复累加。
- `lib/strategies/competition.ts`：`netPnl` 不再二次扣 fee；排行榜新增 BTC 买入持有基准与现金对照、
  `rankScore` 排名、`MIN_RANKED_TRADES` 排名门槛、fallback 席位不可晋升 / 不排名。
- `lib/strategies/live-pilot.ts`：删除 paper-gate waiver；live pilot 只接受 provisional / validated。
- `components/competition-panel.tsx` / Telegram `/comp`：展示基准、超额收益、unranked 状态。

## 6. 改动记录（2026-12-26，第二批：研究纪律）

- `lib/strategies/stats.ts`（新）：收益矩、`normalCdf/normalInv`、`deflatedSharpeRatio`（DSR）、
  `probabilityOfBacktestOverfitting`（CSCV）、`bonferroniP`。
- `lib/strategies/trials.ts` + `prisma/schema.prisma`（`StrategyTrial`）+ `scripts/056_strategy_trials.sql`：
  全局试验登记，指纹去重，`effectiveTrialCount = max(本轮 variant 数, 全局登记数)`；DB 不可用时 fail-soft。
- `lib/strategies/validation-v2.ts` / `validation-1h.ts`：变体登记进 registry；门禁改用 **adjusted p < 0.1**
  （修复此前用 nominal p 导致 Bonferroni 实际未生效的问题）；新增 `deflatedSharpe >= 0.9` 门禁；
  walk-forward 只使用前 550 天（2h）/ 400 天（1h）研究窗口；`trialFactor` / `deflatedSharpe` 写入 summary。
- `lib/strategies/holdout.ts`（新）：`HOLDOUT_DAYS = 180` 锁存切分 + `evaluateHoldout` 一次性确认。
- `lib/strategies/competition.ts`：晋升门槛提到 30 天 / 20 笔 / 2× 费用压力（`stressNetPnlAfterFee`）。

## 7. 改动记录（2026-12-26，第三批：holdout 审计 / 容量 / 登记覆盖）

- `lib/strategies/holdout.ts` + `app/api/strategies/holdout/route.ts`：`runLockedHoldoutCheck` 一次性
  holdout（已评估则 409），写 `strategy_evaluations`（`window_label = "holdout"`）作为审计行，结果并入
  `candidate.validation_summary.holdout`；管理员 POST 触发。
- `lib/strategies/tournament.ts`：90 天锦标赛的 47 个变体也登记进 trial registry（`protocol = "tournament-90d"`）。
- `lib/strategies/backtest.ts`：新增 `BacktestOptions.initialEquityUsd`，让 impact 模型看到真实美元规模。
- `lib/strategies/capacity.ts`（新）+ `docs/capacity-curve.md`：容量曲线 `capacityCurve`（默认 1万/10万/100万/1000万，
  线性冲击 10bps / 1% 小时成交量），输出 `capacityUsd` 门槛。

## 8. 改动记录（2026-12-26，第四批：PBO 门禁 / 滞后 regime / LLM 假设与校准）

- `lib/strategies/validation-v2.ts` / `validation-1h.ts`：每个 fold 对全部 variant 计算测试集收益 → CSCV PBO，
  门禁加 `pbo <= 0.5`（null = fail-closed），`pbo` 写入 summary；v2 另存 `regimesLagged`（每 fold `regimeLagged`）。
- `lib/strategies/regimes.ts`：`classifyWindowLagged`（标签窗口 = start 前 30 天再滞后 1 bar，覆盖不足 50% 返回 null）。
- `lib/strategies/competition.ts`：提案新增 `hypothesis` + `confidence`（写入 seat params，leaderboard 暴露）；
  `modelCalibration`（仅 llm 席位、≥ MIN_RANKED_TRADES，Brier / hitRate / meanConfidence）；`REPROPOSAL_DAYS = 7` +
  `reproposeStaleSeats`（cron 内按 owner 调用，更新 seat + paper deployment 参数并 invalidate 缓存 agent；模型失败保留旧参数记 `last_error`）。
- 测试：`strategy-regimes.test.ts`（+2）、`strategy-competition.test.ts`（+2 校准/解析）、`strategy-competition-reproposal.test.ts`（新 4 例）。

## 9. 改动记录（2026-12-26，第五批：cross-sectional 运行时）

- `lib/trading/cross-sectional-runtime.ts`（新）：`isCrossSectionalFamily`、`rankCrossSectionalLegs`
  （lookback 收益排名，momentum / mean_reversion 反向；多空交替腿、`topN`/`maxLegs` 截断）、
  `shouldRebalanceCrossSectional`（空仓立即调仓，否则按 `rebalanceBars × 1h` 时钟）。
- `lib/trading/strategy-runtime.ts`：`RuntimeFamily` 加入两个 cross-sectional family；单币 `evaluateRuntimeSignal` 返回 null、
  `shouldExitRuntime` 返回 false（横截面只走组合路径）。
- `lib/trading/deployment-runtime.ts`：`RUNTIME_FAMILIES` 加入两族；映射 `rebalanceBars` / `topN` / `crossSectionalMode`
  （`cross_sectional_mean_reversion` 默认均值回归）。
- `lib/trading/agent.ts`：`scanAndEnter` 对横截面走 `rebalanceCrossSectional`（到点平旧腿 → 按排名开多空腿，复用 `executeEntry`
  的风控/资金/记账）；`applyExits` 对横截面跳过单币 signal-fade，仅保留 TP/SL/日熔断。
- `lib/strategies/curated.ts` / `validation-v2.ts`（trader 假设）：cross-sectional 候选 `runtime_supported = true`。
- 测试：`cross-sectional-runtime.test.ts`（新 7 例，含 agent 调仓）、`deployment-runtime.test.ts` / `strategy-runtime.test.ts` 更新。
