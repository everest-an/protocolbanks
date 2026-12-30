import { createHash } from 'node:crypto'

/**
 * Deterministic public identifier for a strategy author. Public discovery
 * responses must never expose the internal auth user id (`author_id`).
 */
export function publicLeaderId(authorId: string): string {
  return `ldr_${createHash('sha256')
    .update(`tradefi:leader:${authorId}`)
    .digest('hex')
    .slice(0, 20)}`
}
