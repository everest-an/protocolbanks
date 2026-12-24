/**
 * Basic SSRF guard for user-supplied webhook URLs. Blocks non-http(s) schemes,
 * loopback/private IP literals and local hostnames before server-side fetch().
 */
export function isPrivateHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "")
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) return true
  if (host === "::1" || host === "0:0:0:0:0:0:0:1") return true
  if (host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80")) return true
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (!ipv4) return false
  const [a, b] = [Number(ipv4[1]), Number(ipv4[2])]
  return (
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a === 0
  )
}

export function isSafeWebhookUrl(raw: string): boolean {
  try {
    const url = new URL(raw)
    if (url.protocol !== "https:" && url.protocol !== "http:") return false
    if (isPrivateHostname(url.hostname)) return false
    return true
  } catch {
    return false
  }
}
