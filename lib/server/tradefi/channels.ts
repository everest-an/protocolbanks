import { FollowError } from './follows'

// 渠道归属白名单（SETTLEMENT.md「拒绝无凭证渠道归属」）：只有登记在
// TRADEFI_CHANNEL_WHITELIST（逗号分隔）里的渠道标识才允许经 confirm 建立；
// 环境未配置或为空时对任何非空 ref 一律拒绝（fail closed），null 恒合法。
const REF_SHAPE = /^[\x21-\x7e]{1,100}$/

export function validateChannelRef(ref: string | null): string | null {
  if (ref === null) return null
  if (!REF_SHAPE.test(ref)) throw new FollowError('CHANNEL_INVALID')
  const whitelist = (process.env.TRADEFI_CHANNEL_WHITELIST || '')
    .split(',')
    .map(s => s.trim())
    .filter(s => s.length > 0)
  if (!whitelist.includes(ref)) throw new FollowError('CHANNEL_INVALID')
  return ref
}
