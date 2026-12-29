# Sol 模拟订单状态计算切片

- 基线 `e2214cd0`；文件 `lib/server/tradefi/order-state.ts`、`__tests__/tradefi/order-state.test.ts`。
- RED：未实现时订单测试 3 项失败，退出码 1；另外未知订单收到部分成交后错误变为 partial 的反例失败，退出码 1。
- GREEN：`pnpm exec jest __tests__/tradefi --runInBand` 退出码 0，最近一次对已完成切片的指定四套件运行 14 项通过；相关计算、风险、状态文件及测试的 ESLint 退出码 0。
- 状态：只验证状态计算、部分成交上限与未知状态保留；订单持久化、唯一成交、实际场所对账及 API 未实现，不能认定 B2 通过或用于实际执行。
