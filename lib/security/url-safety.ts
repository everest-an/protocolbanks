/**
 * Static SSRF guard for user-supplied webhook URLs. Blocks non-http(s) schemes,
 * local hostnames and loopback/private/link-local/reserved IP literals before
 * server-side fetch(). Redirect following must also be disabled at the fetch
 * call site; DNS resolution at delivery time is a separate residual risk.
 */
const BLOCKED_HOST_SUFFIXES = [
  ".localhost",
  ".local",
  ".internal",
  ".lan",
  ".home.arpa",
]

function parseIPv4(host: string): number[] | null {
  const match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (!match) return null
  const parts = match.slice(1).map(Number)
  if (parts.some((part) => part > 255)) return null
  return parts
}

function isPrivateIPv4([a, b, c]: number[]): boolean {
  return (
    a === 0 || // "this network"
    a === 10 || // private
    a === 127 || // loopback
    (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
    (a === 169 && b === 254) || // link-local / cloud metadata
    (a === 172 && b >= 16 && b <= 31) || // private
    (a === 192 && b === 0 && c === 0) || // IETF protocol assignments
    (a === 192 && b === 0 && c === 2) || // documentation TEST-NET-1
    (a === 192 && b === 168) || // private
    (a === 198 && (b === 18 || b === 19)) || // benchmarking
    (a === 198 && b === 51 && c === 100) || // documentation TEST-NET-2
    (a === 203 && b === 0 && c === 113) || // documentation TEST-NET-3
    a >= 224 // multicast and reserved/broadcast
  )
}

function isPrivateIPv6(host: string): boolean {
  const lower = host.toLowerCase()
  if (lower === "::" || lower === "::1") return true

  // IPv4-mapped (::ffff:7f00:1), IPv4-compatible (::7f00:1), NAT64 (64:ff9b::)
  // and other special-purpose prefixes are never valid webhook destinations.
  if (lower.startsWith("::") || lower.startsWith("64:ff9b:")) return true

  const firstHextet = Number.parseInt(lower.split(":")[0] || "", 16)
  if (!Number.isFinite(firstHextet)) return true

  return (
    firstHextet === 0 || // unspecified / loopback / mapped / compatible
    (firstHextet & 0xfe00) === 0xfc00 || // unique local fc00::/7
    (firstHextet & 0xffc0) === 0xfe80 || // link-local fe80::/10
    (firstHextet & 0xff00) === 0xff00 // multicast ff00::/8
  )
}

export function isPrivateHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "")
  if (!host) return true
  if (host === "localhost") return true
  if (BLOCKED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))) return true

  if (host.includes(":")) return isPrivateIPv6(host)

  const ipv4 = parseIPv4(host)
  if (ipv4) return isPrivateIPv4(ipv4)

  return false
}

export function isSafeWebhookUrl(raw: string): boolean {
  try {
    const url = new URL(raw)
    if (url.protocol !== "https:" && url.protocol !== "http:") return false
    if (url.username || url.password) return false
    if (isPrivateHostname(url.hostname)) return false
    return true
  } catch {
    return false
  }
}
