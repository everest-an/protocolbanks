# Sol 本地计算及风控切片

- 基线 `e2214cd0`，工作树 `tradefi/sol`；合同为同树 `API.md` 与 `SETTLEMENT.md`，本切片不改契约。
- 文件：`lib/server/tradefi/calculations.ts`、`lib/server/tradefi/risk.ts`、`__tests__/tradefi/calculations.test.ts`、`__tests__/tradefi/risk.test.ts`。
- RED：上述测试对明确抛出 `Not implemented` 的函数运行，各 4 项失败，退出码 1。最初模块不存在时运行也失败，不能单独算行为 RED。
- GREEN：`pnpm exec jest __tests__/tradefi/calculations.test.ts __tests__/tradefi/risk.test.ts --runInBand`：2 套件、9 项通过，退出码 0；新增反向未决买单用例先失败再修复；对应四文件执行 `pnpm exec eslint` 退出码 0。
- 独立复算：买入费 100×0.0002=0.020000，卖出费 110×0.0002=0.022000，余额 1000−100−0.020000+110−0.022000=1009.958000；亏损样本 1000−100−0.020000+90−0.018000=989.962000。42000 最小单位分配 12600+6300+23100=42000，10001 分配 3000+1500+5501=10001。
- 后续全量 TradeFi 测试与策略模块并发执行时，因其测试先行且实现文件尚未创建而退出 1；该结果不能作为最终回归结论。此前列示两套计算与风险测试通过。
- 状态：计算和风险判断函数的列示测试 PASS；B2/B3 整体未完成。没有 API、持久化、并发原子预算、订单执行、账本、收入来源核验、异议或结转；不得用于真实资金或宣称可联调。未测试数据库集成。
