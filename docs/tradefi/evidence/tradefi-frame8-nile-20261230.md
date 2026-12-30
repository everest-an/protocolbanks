# C2 链上结算：Nile 部署/注资/publish/claim（第 8 帧实测）

- 2026-12-30 02:09:33 开始，02:47 收口（40 分钟截止内）。用户已授权 Nile 测试网部署与交易；钱包 `~/.config/tradefi-testnet/nile-wallet.json`（TVFDLUWbyQYPNNXr57ytRpJzEZiBx2ELFC），私钥仅本地读取、未入库未日志；未触主网/真实资金/共享库/提交推送。
- 合约：`contracts/contracts/tradefi/LocalSettlement.sol`。**TVM 迁移注记**：hardhat 默认选 0.8.28+cancun（PUSH0/mcopy），TVM 不支持——已在 hardhat.config overrides 把 `contracts/tradefi/LocalSettlement.sol` pin 到 **0.8.20 + evmVersion paris** 后重编译（改动保留工作树未提交）。本地 68 项测试既有通过，本帧未重复跑。
- 链上合约：**TUPa7nfvs5j7jWbvGVdpZHMBz4KnAuLpX8**（hex 41ca0ddfbbb763957bc6f157dc3ea59751e389ea24）；构造参数 token=TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf、multisig=vault=测试钱包、version='nile-frame8-1.0'。链上回读验证：`networkChainId()=3448148188`（Nile）、`token()`=USDT hex、`version()` 一致。

## 五笔链上交易（txid/能量/费/台账）

| 用途 | txid | block | energy | 净带宽费(SUN) | 总费(SUN) | fee_usd(manual_est 1TRX=$0.25) | 状态 |
|---|---|---|---|---|---|---|---|
| 部署 | ca9870f3…6696a65 | 74004745 | 810129 | 7274000 | 88286900 | 22072(=$0.022072) | SUCCESS |
| approve 10 USDT_j | 17e39230…20dc383 | 74004812 | 22688 | 0 | 0 | 0 | SUCCESS |
| fund 10 USDT_j | d1c59d4d…4103e2 | 74004831 | 60245 | 314000 | 6338500 | 15846 | SUCCESS |
| publish 批次 18900 | 4b2fc71c…3cfc7550 | 74005012 | 231137 | 572000 | 23685700 | 59214 | SUCCESS |
| claim 作者 12600 | 7babc349…705837 | 74005273 | 41123 | 314000 | 4426300 | 11066 | **REVERT** |

以上 5 行已写入 frame7 隔离库 `tradefi_chain_txs`（可信服务端直写，非受控入口，如实注明；fee_native_units=TRX SUN，fee_usd_units=USD 1e-6，`usd_rate_source='manual_est'` 假设 1 TRX=$0.25 标注）。重复写入由 txid UNIQUE 拒绝（实测 dup_check=0）。

## 链上状态对照（triggerConstantContract 回读）

- `totalFunded()=10000000`（10 USDT_j，注资成功）；钱包 USDT_j 1000→990（注资前后）
- publish：`batchCount()=1`、`totalLocked()=18900`（作者 12600 + 渠道 6300，批次 `keccak256('batch:2026-11:nile-frame8')`=0xf54f1d04…，与 tronweb 报错回显交叉一致）；渠道收款人=一次性生成地址（每轮不同，仅 publish 记录）
- **重复发布拒绝（语义实证）**：同 batchId 重复 publish 连续 5 笔 tx 全部 REVERT（DuplicateBatch/DuplicateEntitlement），energy 仅 811（低耗拒绝路径）
- claim 作者权益：**REVERT ×5**，链上 `contractResult=SafeERC20FailedOperation(USDT)`（0x5274afe7+USDT 地址）——Nile 测试 USDT_j 对**合约地址转出**拒绝（测试代币自身限制）；totalPaid=0、钱包余额 990 不变（无资金移动，零损失）。按帧令不硬闯，列缺口。

## 如实记录的过程失败

1. 首轮 publish 后重复跑脚本 → DuplicateBatch REVERT×5（确定性 keccak 批次被占用）——转化为"重复权益拒绝"语义实证。
2. claim REVERT 根因=USDT_j 合约转出限制（见上）；非能量不足、非编译不兼容。
3. 工具层：tronweb v6 移除 `getTransactionsRelated`（改 TronGrid REST）、`utils.sha3` 不存在（改 ethers keccak256）、contract 实例方法无 `.send()`（改 transactionBuilder+trx.sign+sendRawTransaction 底层流）、bytes32 需 0x 前缀、tuple 内 address 需 20 字节 EVM hex、constant_result[0] 为裸 hex 字符串、Nile 节点多次 30s 超时（退避重试后成功）。

## 剩余缺口

- claim 到账闭环被测试 USDT_j 的合约转出限制挡住：候选=换支持合约转出的测试代币（自行部署 mock USDT）或 USDT_j 白名单机制；下一帧按此路径复测（能量预算：claim 成功约 4-6 万 energy）。
- 服务端 `tradefi_chain_txs` 写入仍为可信直写；受控写入入口（帧 5 遗留）未接线。
- statements.batch_id（'batch:2026-11' 语义键）与链上批次 id（keccak 全量 hex）未做映射对齐。

## 复跑命令

```bash
cd /Users/aricredemption/Projects/Protocol-Bank-sol/contracts
node node_modules/.nile-c2-deploy.mjs    # 部署（会再生成新合约地址；脚本读钱包文件，不落日志）
node node_modules/.nile-c2-interact.mjs  # approve（幂等）/条件 fund/publish/claim
node node_modules/.nile-c2-final.mjs     # 只读对照 + claim
docker exec tradefi-frame7-0154 psql -U postgres -d frame7 -c "SELECT txid,status,energy_used,fee_native_units FROM tradefi_chain_txs WHERE network='NILE'"
```
