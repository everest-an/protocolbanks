# C1 本地合约证据

- 范围：仅本地 Hardhat，测试代币；不构成整体项目、C2、部署或审计验收。C2：BLOCKED（未获测试网授权及独立测试资源）。
- 目标：`/Users/aricredemption/Projects/Protocol-Bank-sol`，分支 `tradefi/sol`，HEAD `e2214cd0b680f6af78908e89c56476e3f9fd3a0a`。工作树已有其他未跟踪后端工作与文档，未修改它们。
- 代码：`contracts/contracts/tradefi/LocalSettlement.sol`、`contracts/contracts/tradefi/SettlementToken.sol`（测试专用）、`contracts/test/LocalSettlement.test.ts`。
- 工具：Node v26.7.0、Hardhat 2.28.4；本地 Solidity 编译器选择 0.8.28，EVM target Cancun。
- 目标 `contracts/.env` 不存在。最终测试及编译使用 `env -i PATH="$PATH" HOME="$HOME"` 清空继承变量、默认 dotenv 查找目录为 contracts，不加载生产环境变量；初期红灯及初次复测未清空继承变量，不能证实这些运行中 Hardhat 配置未读取到继承的环境变量。所有测试显式或默认仅用进程内 Hardhat；没有执行网络部署、测试网、真实资金操作、提交或推送。

## 红灯及修正

1. 初次误在主工作目录执行 `npm test -- --grep "LocalSettlement C1"`，退出 1：调用的是根 Jest，参数 `--grep` 不支持；没有执行目标合约测试。
2. 在目标 contracts 执行 `npm test -- --grep "LocalSettlement C1"`，退出 4：0 passing、4 failing，均为测试代币 artifact 尚不存在（HH700）。这是缺少测试基础设施的红灯，而非四项行为均已独立红灯；未逐项做到完整行为级 TDD。
3. 初版实现后同命令退出 2：2 passing、2 failing；批内重复先报资金不足（实现缺陷），暂停错误名称测试与实现不一致。修正测试名称后复跑退出 1：3 passing、1 failing，批内重复仍报资金不足；之后修正批内重复检测和注资账本。
4. `env -i PATH="$PATH" HOME="$HOME" npm test -- --network hardhat --grep "emits each published entitlement"` 退出 1：0 passing、1 failing，缺少 `EntitlementPublished` 事件；添加事件后完整 C1 测试通过。

## 最终验证

在 `contracts` 目录：

- `env -i PATH="$PATH" HOME="$HOME" npm test -- --network hardhat --grep "LocalSettlement C1"`：退出 0，8 passing；编译 1 个 Solidity 文件。涵盖指定金库注资、锁定地址付款、重复领取、批内及跨批重复权益、差 1 单位资金、21 项上限、未授权发布、意外转账不生成权益、跨批资金占用、转账失败回滚与重试、错误精度及暂停后领取。
- `env -i PATH="$PATH" HOME="$HOME" npm test -- --network hardhat`：退出 0，68 passing（含 C1 8 项）。
- `env -i PATH="$PATH" HOME="$HOME" npm run compile`：退出 0，Nothing to compile；前述测试已实测编译新增合约。
- 两独立批次测试：注资和累计应付 31500；作者余额增量 25200，渠道余额增量 6300，累计已付 31500（最小单位）。这是合约付款样本，不证明平台留存、收入计算或账外对账。

## 范围和风险

- `multisig` 只是固定授权地址，合约未强制地址必须是多签，也未在本地模拟多签门限；上线前须独立核验。
- 同一来源换权益号的去重、地址重新验权及 48 小时等待、争议、对账和结算期由链下负责；本合约不执行这些规则，也没有相关本地集成证据。已发布权益地址不可更改。
- 构造函数检查六位精度；注资检查到账数量，但无法证明任意代币的全部行为兼容。实际代币必须单独审查和验证。编译使用 Cancun，不代表 TRON/Nile 字节码兼容或授权部署。
- 累计注资/累计应付及余额检查假定选用受控、无重定价的标准测试代币；本地测试不构成安全审计。
