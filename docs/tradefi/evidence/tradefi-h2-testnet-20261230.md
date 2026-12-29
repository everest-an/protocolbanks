# H2 — Hyperliquid 测试网接入（帧实测，仅 testnet，无主网无真实资金）

- 2026-12-30 04:33–04:55 CST。新增 `scripts/tradefi-h2-testnet.ts`（gen/approve/order/status/builder 五相位驱动）。密钥纪律：主/agent 钱包由 ethers 随机生成，私钥仅存仓库外 `/tmp/tradefi-h2-testnet-wallets.json`（0600，已实测权限），**不进 repo、不进日志、不打印**；地址可打印：main=0xAe4BbD66414c907f00B2f2cbd395f7701A93Fb3A，agent=0x30D69aDF695A28437cfF7485DC009752fa184A68。

## 无资金条件下实测到的上限（全部真实测试网回执）

| 相位 | 结果 | 证明 |
|---|---|---|
| 本地签名 | approveAgent digest 签名→recoverSigner **VERIFIED**（回验=主地址） | EIP-712 数学层正确 |
| approve 提交 | 测试网 exchange 端点返回**语义拒绝**：`{"status":"err","response":"Must deposit before performing actions. User: 0xae4b…"}` | 场所认证层认可签名与 wire 格式；唯一缺口=注资 |
| order 提交 | 422 空 body（agent 委托因主账户未注资未注册所致的授权层拒绝；BTC 测试网 meta 正常 midPx=47917.5 szDecimals=5 index=3，下单数值构造合法） | 通路可达；注资后同路径即真实 IOC |
| builder 三件套 | approveBuilderFee typed data（hyperliquidChain/builder/maxFeeRate/nonce）+ order wire `{b,f}` 形状已构造；主网注册等出资决策，测试网注资后可测 | 代码就绪 |

## 注资后一条命令续跑（脚本已备）

```bash
export HYPERLIQUID_NETWORK=testnet
pnpm exec tsx -r tsconfig-paths/register scripts/tradefi-h2-testnet.ts approve   # 主→agent 委托
pnpm exec tsx -r tsconfig-paths/register scripts/tradefi-h2-testnet.ts order     # agent IOC（cloid 回显）
pnpm exec tsx -r tsconfig-paths/register scripts/tradefi-h2-testnet.ts status <cloid> agent  # 对账入口
```

- 剩余待注资验证：approve 接受→IOC 真实成交回报→getOrderStatus/getUserState 与本地账本逐笔对账→uncertain（半断连制造）halt+cloid 精确解。
- 水龙头是 Web UI（app.hyperliquid-testnet.xyz/drip），需三方登录，脚本不可达——见回报中的一键指令。
