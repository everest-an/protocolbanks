# B3 月度模拟收入计算切片：本地证据

状态：仅独立纯函数切片，**不代表 B3 已通过**。输出明确标记 `mode: simulation`，不得转换为真实应付或用于付款。没有真实数据、外部网络、链或数据库调用。

## 验证（工作目录为本工作树根）

- 先新增 `__tests__/tradefi/revenue.test.ts`，执行 `./node_modules/.bin/jest __tests__/tradefi/revenue.test.ts --runInBand --no-cache`：失败，因待实现模块不存在，0 个测试执行（模块缺失红灯，并非断言失败）。
- 实现后补充未批准成本测试，再执行同命令：1 个断言失败，未批准成本未被拒绝；补充验证后转绿。
- `./node_modules/.bin/jest __tests__/tradefi/revenue.test.ts __tests__/tradefi/calculations.test.ts --runInBand --no-cache`：2 suites、12 tests 通过。
- `./node_modules/.bin/eslint lib/server/tradefi/revenue.ts __tests__/tradefi/revenue.test.ts`：退出码 0。
- `./node_modules/.bin/tsc --noEmit --incremental false --target es2020 --module commonjs --moduleResolution node --skipLibCheck lib/server/tradefi/revenue.ts`：退出码 0，仅检查该模块及其依赖，非全项目类型检查。

## 范围与限制

- 调用方必须提供完整模拟历史；函数按 UTC 月份字符串排序重放，同来源在完整输入内去重、异体拒绝。没有持久化、跨调用去重或并发保护；遗漏历史或单独调用月份会丢失结转和去重上下文。
- 只计 `received`，其他状态不计；同来源的状态变化被视为冲突，应在调用前确定最终快照。退款、批准成本、有符号调整按独立来源入账；成本批准是调用方提供的模拟标记，不验证真实审批。所有数额均为 bigint 最小单位。
- 按币种、作者、渠道、规则版本隔离并按月汇总、负额结转；渠道必须同时提供非空归属凭证。凭证真伪、来源真实性、币种精度、外币到账和兑换均由外部核验，本函数不执行兑换或生成 USDT 应付。直接归属需显式 `channel: null` 和 `channelProof: null`，不推断未知渠道。
- 仅按现有 `splitRevenue` 的固定测试费率计算，作者 3000 bps、渠道 1500 bps，向下取整、余额归平台；无渠道部分归平台。规则 ID 只用于隔离，不能驱动其他费率。
- 未接 API、账单状态、异议、阈值滚存、权益、防重数据库、真实应付、测试网或链上核验；未运行全项目测试或 B3 端到端验收。须另行实现隔离存储及来源、授权与归属核验，且模拟数据禁止转为真实应付。
