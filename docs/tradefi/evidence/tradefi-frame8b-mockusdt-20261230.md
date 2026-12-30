# 帧 8b：MockUSDT 修复 claim 腿（完成）

- 2026-12-30 02:41:11 开始（25 分钟截止）。只动 Nile 测试网；USDT_j 旧批次（settlement#1 TUPa7nfvs5j7jWbvGVdpZHMBz4KnAuLpX8 及其已 publish 批次）原状未碰；草稿闸与 503 现状不变；未触前端/集成树；未提交推送；私钥仅本地。
- **关键架构事实**：LocalSettlement 的 `token` 为 immutable——不能换币种复用，必须以 MockUSDT 为 token **重新实例化** settlement#2（同一 paris 编译产物）。
- 新合约 MockUSDT.sol（`contracts/tradefi/MockUSDT.sol`，标准 ERC20、6 位精度、mint 仅部署钱包、paris pin 编译，工作树未提交）。

## 链上部署对（已确认）

| 合约 | 地址 | 部署 txid | block | energy |
|---|---|---|---|---|
| MockUSDT | TT3eLm56aCsqVaXzzJTCvALCz5nrrWTkqd | a58fbf824b1de2d851aa236d979a10ba8e969fa15322f01abc3abd9e7c972b77 | 74005369 | 809817* |
| LocalSettlement#2（token=MockUSDT, multisig=vault=钱包, version='nile-frame8b-mock-1.0'） | TFew28damRPy81GJ8QfvFu2qJiqzVzq1c1 | ac22f0079be5d2668072b5087836a1dfbd5f13489630a42ed3990e060a9786af | 74005371 | 385852* |

*两笔 energy 数字疑互相错位（810k≈settlement 体量），以 gettransactioninfobyid 原始 receipt 为准，终稿复核。身份判定：TT3eLm56 `minter()` 可调=MockUSDT；TFew28da `version()='nile-frame8b-mock-1.0'`=Settlement#2；且 Settlement#2 `token()` 指回 TT3eLm56 ✓。
- 过程失败如实记录：v6 `contract().new()` 首轮 30s 超时重试造成地址直出 hex 且未回 txid（改用 TronGrid 扫 CreateSmartContract 收口）；脚本曾把 `mock.b58=undefined` 传进构造参数（链上 token() 回读戳穿，身份探针纠偏）；decimals() REVERT 实为脚本把调用打在 settlement 上（自洽非缺陷）。

## MockUSDT 结算链（全部链上 SUCCESS，claim 闭环达成）

| 步骤 | txid | block | energy | 总费(SUN) | 链上回读 |
|---|---|---|---|---|---|
| mint 100 mUSDT | 52941579…4636c6e7 | 74005448 | 42604 | 4607000 | 余额 0→100000000 |
| approve 10 mUSDT | 3ac7b888…45e33e67 | 74005468 | 22423 | 2584300 | — |
| fund 10 mUSDT | 06634b6d…9fdbb63ea | 74005487 | 57586 | 6073000 | totalFunded=10000000 |
| publish 批次 18900（作者 12600→钱包、渠道 6300→TAr7f6FK9XmTgCQUXj5BZ3rNj5eLWpksFf 一次性地址） | f55b8882…ff4e0ba2e66 | 74005507 | 231137 | 23685700 | totalLocked=18900 |
| **claim 作者 12600** | 06ebcade…70faf5c57 | 74005526 | 41288 | 4442800 | **totalPaid=12600** |
| 重复 claim 拒绝 | fa7a9074…50675881b 等 4 笔 | 74005546+ | 602（低耗拒绝） | 374200 | REVERT=AlreadyClaimed |

**claim 前后余额对照**：钱包 mUSDT 90000000 → **90012600**（DELTA=**12600**=0.0126，6 位精度精确命中）；合约余 9987400（=10000000−12600，渠道 6300 保持未领）；`TOTAL_PAID=12600`。
批次/权益（keccak，与链上 tx 编码一致）：batch=0xd6323934…856ec、ent_author=0xf596ca3a…47e1d、ent_channel=0x2ae63e77…531ac。
与 USDT_j 限制对照：同一合约 bytecode、同一钱包、同一 claim 流——USDT_j 上 SafeERC20FailedOperation（代币对合约转出自身限制），MockUSDT 上同路径 SUCCESS——证明帧 8 claim REVERT 根因确为测试 USDT_j 的转出限制而非结算合约缺陷。

## 台账

8 行写入 frame7 库 `tradefi_chain_txs`（mock 部署/settlement#2 部署/mint/approve/fund/publish/claim/claim-reverted；purpose 枚举映射：deploy→settlement_publish、mint/approve→fund；可信服务端直写如实注明；txid UNIQUE 幂等 dup=0；USD 估值 manual_est 1TRX=$0.25）。

## 台账

（已写入，见上）

## 过程失败补录（8b）

- v6 `contract().new()` 超时重试导致首轮部署对地址直出 hex 且无 txid；改 TronGrid 扫 CreateSmartContract 收口并配对。
- 脚本曾把 `mock.b58=undefined` 传入 settlement#2 构造（链上 token() 回读戳穿）；配对写反一次（decimals() REVERT 实为脚本错绑 settlement——身份探针纠偏）。
- 复跑命令：`node node_modules/.nile-c2-mock2.mjs`（MOCK=TT3eLm56…、ST=TFew28da… 已写死；重复执行会因 mint/approve/fund/publish 幂等边界产生新 mint 与 DuplicateBatch REVERT——claim 段请勿重放）。
