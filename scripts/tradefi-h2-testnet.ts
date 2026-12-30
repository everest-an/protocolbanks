/**
 * H2 测试网驱动（仅 Hyperliquid testnet，只读行情+真实测试网交易动作，无主网无真实资金）。
 * 密钥纪律：私钥仅存 /tmp 外部 0600 文件（不进 repo、不进日志、不打印）；地址可打印。
 *
 * 用法：tsx scripts/tradefi-h2-testnet.ts <phase>
 *   gen      生成主钱包+agent 钱包（/tmp 0600；打印地址）
 *   approve  主钱包签名 ApproveAgent → 提交测试网（无需资金）
 *   order    agent 签 IOC 市价单 → 提交测试网（0 余额时场所将拒单，回执仍证明通路与签名）
 *   status   按 cloid 精确查询订单状态（对账入口）
 *   builder  builder code 三件套本地验证（approveBuilderFee typed data + order builder 字段构造）
 * 环境变量：HYPERLIQUID_NETWORK=testnet
 */
import { existsSync, readFileSync, writeFileSync, unlinkSync, statSync } from 'node:fs'
import { Wallet } from 'ethers'
import {
  approveAgentTypedData, approveAgentDigest, submitApproveAgent, recoverSigner,
  placeMarketOrder, getUserState, getOrderStatus, signL1Action,
} from '../lib/trading/exchange'
import { Signature } from 'ethers'

function signDigest(wallet: Wallet, digest: string) {
  const sig = Signature.from(wallet.signingKey.sign(digest))
  return { r: sig.r, s: sig.s, v: sig.v >= 27 ? sig.v : sig.v + 27 }
}

const KEYFILE = '/tmp/tradefi-h2-testnet-wallets.json' // 仓库外；0600；帧末未注资则删除
const AGENT_NAME = 'tradefi-h2-agent'

function loadWallets(): { main: Wallet; agent: Wallet; mainAddr: string; agentAddr: string } {
  if (!existsSync(KEYFILE) || (statSync(KEYFILE).mode & 0o777) !== 0o600) {
    throw new Error('wallet keyfile missing or insecure; run `gen` first')
  }
  const raw = JSON.parse(readFileSync(KEYFILE, 'utf8')) as { mainKey: string; agentKey: string }
  const main = new Wallet(raw.mainKey), agent = new Wallet(raw.agentKey)
  return { main, agent, mainAddr: main.address, agentAddr: agent.address }
}

const PHASE = process.argv[2]

if (PHASE === 'gen') {
  if (existsSync(KEYFILE)) { console.log('[h2] keyfile already exists; reuse (address below)') }
  else {
    const main = Wallet.createRandom(), agent = Wallet.createRandom()
    writeFileSync(KEYFILE, JSON.stringify({ mainKey: main.privateKey, agentKey: agent.privateKey }), { mode: 0o600 })
    console.log('[h2] wallets generated (keys in', KEYFILE, 'mode 0600, never logged)')
  }
  const { mainAddr, agentAddr } = loadWallets()
  console.log('[h2] main address =', mainAddr)
  console.log('[h2] agent address =', agentAddr)
  console.log('[h2] faucet: fund main address on https://app.hyperliquid-testnet.xyz/drip (manual, needs login)')
  process.exit(0)
}

if (PHASE === 'approve') {
  const { main, agentAddr } = loadWallets()
  const nonce = Date.now()
  const typed = approveAgentTypedData({ agentAddress: agentAddr, agentName: AGENT_NAME, nonce })
  const digest = approveAgentDigest(typed)
  const signature = signDigest(main, digest)
  const recovered = recoverSigner(digest, signature)
  console.log('[h2] approveAgent local recover:', recovered.toLowerCase() === main.address.toLowerCase() ? 'VERIFIED' : 'MISMATCH')
  submitApproveAgent({
    userAddress: main.address, agentAddress: agentAddr, agentName: AGENT_NAME, nonce,
    signature,
  }).then(res => {
    console.log('[h2] approveAgent venue response:', JSON.stringify(res))
    process.exit(0)
  }).catch(e => { console.error('[h2] approveAgent failed:', e instanceof Error ? e.message : e); process.exit(1) })
} else if (PHASE === 'order') {
  const { agent } = loadWallets()
  const cloid = '0x' + Array.from({ length: 64 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('')
  placeMarketOrder({
    agentWallet: agent, vaultAddress: null, coin: 'BTC', isBuy: true, sizeUsd: 11, cloid,
  }).then(res => {
    console.log('[h2] IOC order venue response:', JSON.stringify(res))
    console.log('[h2] cloid:', cloid)
    process.exit(0)
  }).catch(e => { console.error('[h2] order failed:', e instanceof Error ? e.message : e); process.exit(1) })
} else if (PHASE === 'status') {
  const { mainAddr, agentAddr } = loadWallets()
  const cloid = process.argv[3]
  const who = process.argv[4] === 'agent' ? agentAddr : mainAddr
  Promise.all([
    getOrderStatus(who, cloid as `0x${string}`),
    getUserState(who),
  ]).then(([status, state]) => {
    console.log('[h2] orderStatus:', JSON.stringify(status))
    console.log('[h2] accountValue:', state?.marginSummary.accountValue, 'positions:', JSON.stringify(state?.assetPositions ?? []))
    process.exit(0)
  }).catch(e => { console.error('[h2] status failed:', e instanceof Error ? e.message : e); process.exit(1) })
} else if (PHASE === 'builder') {
  // builder code 三件套本地构造验证（主网注册等资金授权；此处仅代码与签名可证）
  const { main } = loadWallets()
  const nonce = Date.now()
  const maxFeeRate = '0.1%' // 0.1% 上限内；实际 f 字段逐单定
  const fields = [
    { name: 'hyperliquidChain', type: 'string' },
    { name: 'builder', type: 'address' },
    { name: 'maxFeeRate', type: 'string' },
    { name: 'nonce', type: 'uint64' },
  ]
  const typed = {
    domain: { name: 'HyperliquidSignTransaction', version: '1', chainId: 421614, verifyingContract: '0x0000000000000000000000000000000000000000' },
    types: { 'HyperliquidTransaction:ApproveBuilderFee': fields },
    primaryType: 'HyperliquidTransaction:ApproveBuilderFee',
    message: { hyperliquidChain: 'Testnet', builder: main.address, maxFeeRate, nonce },
  }
  console.log('[h2] approveBuilderFee typed data constructed (fields:', fields.map(f => f.name).join(','), ')')
  console.log('[h2] order action builder field shape: { b: <builder 0x-address>, f: <fee bps 0-1000> } — wire into order wire at H3')
  process.exit(0)
} else {
  console.error('phase must be gen|approve|order|status|builder')
  process.exit(2)
}
