import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

// Allowed origins for CORS
const ALLOWED_ORIGINS = new Set([
  process.env.NEXT_PUBLIC_APP_URL || 'https://protocolbanks.com',
  'https://protocolbanks.com',
  'https://www.protocolbanks.com',
  'https://app.protocolbanks.com',
  ...(process.env.NODE_ENV === 'development' ? ['http://localhost:3000', 'http://localhost:3001'] : []),
])

// Security headers to add to all responses
const securityHeaders = {
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "X-XSS-Protection": "1; mode=block",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(self)",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "Content-Security-Policy": [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.google.com https://www.gstatic.com https://cdn.unicorn.studio",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com https://cdn.unicorn.studio",
    "img-src 'self' data: https: blob:",
    "worker-src 'self' blob:",
    "connect-src 'self' https://*.llamarpc.com https://*.infura.io https://*.alchemy.com wss://*.walletconnect.com https://*.walletconnect.com wss://*.walletconnect.org https://*.walletconnect.org https://*.reown.com wss://*.reown.com https://api.web3modal.com https://api.web3modal.org https://rpc.walletconnect.com https://api.rango.exchange https://*.trongrid.io https://*.etherscan.io https://eth.llamarpc.com https://rpc.sepolia.org https://polygon-rpc.com https://mainnet.optimism.io https://mainnet.base.org https://arb1.arbitrum.io https://bsc-dataseed.binance.org https://mainnet.hsk.xyz https://*.basescan.org https://*.arbiscan.io https://*.bscscan.com https://*.polygonscan.com https://*.optimistic.etherscan.io https://cdn.unicorn.studio https://assets.unicorn.studio https://*.publicnode.com https://api.hyperliquid.xyz",
    "frame-src 'self' https://www.google.com https://verify.walletconnect.com https://secure.walletconnect.com https://secure.walletconnect.org",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; '),
}

// Rate limiting store (in production, use Redis)
const rateLimitStore = new Map<string, { count: number; resetAt: number }>()

function checkRateLimit(ip: string, limit: number, windowMs: number): boolean {
  const now = Date.now()
  const key = ip
  const entry = rateLimitStore.get(key)

  if (!entry || now > entry.resetAt) {
    rateLimitStore.set(key, { count: 1, resetAt: now + windowMs })
    return true
  }

  if (entry.count >= limit) {
    return false
  }

  entry.count++
  return true
}

// Paths that require additional security checks
const protectedApiPaths = ["/api/verify-payment", "/api/audit-log", "/api/transactions"]

// Static pages under /strategy that must not go through the definition-slug probe.
const STRATEGY_STATIC_SLUGS = new Set(["daily"])

const STRATEGY_NOT_FOUND_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="robots" content="noindex"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>Strategy not found — ProtocolBANKS</title>
</head>
<body style="margin:0;background:#F7F6F3;color:#111111;font-family:system-ui,-apple-system,Segoe UI,sans-serif;display:grid;min-height:100vh;place-items:center;padding:24px">
<main style="max-width:540px;text-align:center">
<p style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;letter-spacing:.08em;color:#6F6B64">[ 404 · strategy not found ]</p>
<h1 style="font-size:32px;line-height:1.08;margin:16px 0 0;letter-spacing:-.01em">This strategy is not public.</h1>
<p style="color:#6F6B64;line-height:1.6;margin:16px 0 24px">It may be private, archived or the link may be wrong. Browse the public leaderboard to see active strategies, or open Strategy Lab to manage your own definitions.</p>
<a href="/leaderboard" style="display:inline-block;background:#111111;color:#F7F6F3;text-decoration:none;padding:12px 20px;border-radius:6px;font-size:14px;font-weight:500">Open strategy leaderboard</a>
<p style="margin-top:22px;font-size:12px;color:#6F6B64">ProtocolBANKS · protocolbanks.com</p>
</main>
</body>
</html>`

function strategyNotFoundResponse(): NextResponse {
  return new NextResponse(STRATEGY_NOT_FOUND_HTML, {
    status: 404,
    headers: {
      ...securityHeaders,
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  })
}

export async function middleware(request: NextRequest) {
  const requestHeaders = new Headers(request.headers)

  if (request.nextUrl.pathname.startsWith("/api/")) {
    const walletAddress = requestHeaders.get("x-wallet-address")
    const userAddress = requestHeaders.get("x-user-address")

    // Bridge old/new auth headers so all API routes behave consistently
    if (walletAddress && !userAddress) {
      requestHeaders.set("x-user-address", walletAddress)
    }
    if (userAddress && !walletAddress) {
      requestHeaders.set("x-wallet-address", userAddress)
    }
  }

  const response = NextResponse.next({ request: { headers: requestHeaders } })
  // Prefer the platform-set x-real-ip over the first x-forwarded-for entry,
  // which a client can supply unless the edge proxy overwrites it.
  const ip =
    request.headers.get("x-real-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  const path = request.nextUrl.pathname

  // Add security headers to all responses
  for (const [key, value] of Object.entries(securityHeaders)) {
    response.headers.set(key, value)
  }

  // CORS handling for API routes, A2A, MCP, and well-known endpoints
  const needsCors =
    path.startsWith("/api/") ||
    path.startsWith("/.well-known/") ||
    path.startsWith("/api/a2a") ||
    path.startsWith("/api/mcp")

  if (needsCors) {
    const origin = request.headers.get("origin")
    // A2A and MCP endpoints accept cross-origin requests from any AI agent
    const isOpenEndpoint =
      path.startsWith("/.well-known/") ||
      path.startsWith("/api/a2a") ||
      path.startsWith("/api/mcp") ||
      path === "/api/openapi"

    if (isOpenEndpoint) {
      response.headers.set("Access-Control-Allow-Origin", origin || "*")
    } else if (origin && ALLOWED_ORIGINS.has(origin)) {
      response.headers.set("Access-Control-Allow-Origin", origin)
    }
    response.headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, PATCH, OPTIONS")
    response.headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization, x-wallet-address, x-user-address, x-test-mode, x-api-key")
    response.headers.set("Access-Control-Max-Age", "86400")

    // Handle preflight
    if (request.method === "OPTIONS") {
      return new NextResponse(null, { status: 204, headers: response.headers })
    }
  }

  // Provider-gated surfaces stay closed until their explicit launch flag is set.
  const cardsLive = process.env.NEXT_PUBLIC_CARDS_LIVE === "true"
  const agentWalletLive = process.env.NEXT_PUBLIC_AGENT_WALLET_LIVE === "true"
  const isCardsApi =
    path === "/api/cards" ||
    path.startsWith("/api/cards/") ||
    path.includes("/virtual-cards") ||
    path.startsWith("/api/webhooks/rain-agent")
  const isAgentWalletApi =
    path === "/api/v1/agent/wallet" ||
    path.startsWith("/api/v1/agent/wallet/") ||
    /^\/api\/agents\/[^/]+\/wallet(?:\/|$)/.test(path)

  if (!cardsLive && isCardsApi) {
    return NextResponse.json(
      { error: "Cards are coming soon while provider onboarding completes." },
      { status: 503, headers: response.headers },
    )
  }
  if (!agentWalletLive && isAgentWalletApi) {
    return NextResponse.json(
      { error: "Agent wallets are coming soon." },
      { status: 503, headers: response.headers },
    )
  }

  // Unknown docs slugs must 404 at the router. The root layout streams, so a
  // page-level notFound() would render the 404 UI with a 200 status.
  if (path === "/docs" || path.startsWith("/docs/") || path === "/zh/docs" || path.startsWith("/zh/docs/")) {
    const slug = path.replace(/^\/(zh\/)?docs\/?/, "").split("/")[0]
    if (slug && !["quickstart", "concepts", "api", "security"].includes(slug)) {
      return new NextResponse("Not found", { status: 404 })
    }
  }

  // Missing, private or archived strategy profiles must 404 at the router for
  // the same streaming reason: probe the lightweight HEAD endpoint and return
  // a real 404 page instead of a streamed 200 not-found state.
  const strategyProfileMatch = path.match(/^\/strategy\/([^/]+)\/?$/)
  if (strategyProfileMatch) {
    let slug = ""
    try {
      slug = decodeURIComponent(strategyProfileMatch[1])
    } catch {
      slug = ""
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) {
      return strategyNotFoundResponse()
    }
    // Static strategy pages (e.g. /strategy/daily) are not definition slugs.
    if (!STRATEGY_STATIC_SLUGS.has(slug)) {
      try {
        const probeUrl = new URL(`/api/strategies/public/${encodeURIComponent(slug)}`, request.url)
        const probe = await fetch(probeUrl, { method: "HEAD", cache: "no-store" })
        if (probe.status === 404) return strategyNotFoundResponse()
      } catch {
        // Fall through to the page, which renders its own not-found state.
      }
    }
  }

  // Rate limit API routes
  if (path.startsWith("/api/")) {
    // A2A endpoint: stricter rate limit for unauthenticated agents
    const isA2A = path.startsWith("/api/a2a")
    const isMcp = path.startsWith("/api/mcp")
    const isProtected = protectedApiPaths.some((p) => path.startsWith(p))
    const limit = isA2A ? 20 : isMcp ? 60 : isProtected ? 30 : 100
    const windowMs = 60 * 1000 // 1 minute

    if (!checkRateLimit(ip, limit, windowMs)) {
      return new NextResponse(JSON.stringify({ error: "Too many requests" }), {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          "Retry-After": "60",
          ...securityHeaders,
        },
      })
    }
  }

  // Block suspicious user agents
  const userAgent = request.headers.get("user-agent") || ""
  const suspiciousPatterns = [/sqlmap/i, /nikto/i, /nessus/i, /nmap/i, /masscan/i, /zgrab/i]

  if (suspiciousPatterns.some((pattern) => pattern.test(userAgent))) {
    console.warn(`[Security] Blocked suspicious user agent: ${userAgent} from IP: ${ip}`)
    return new NextResponse(null, { status: 403 })
  }

  // Check for path traversal attempts
  if (path.includes("..") || path.includes("./")) {
    console.warn(`[Security] Blocked path traversal attempt: ${path} from IP: ${ip}`)
    return new NextResponse(null, { status: 400 })
  }

  // Add request ID for tracing
  response.headers.set("X-Request-ID", crypto.randomUUID())

  return response
}

export const config = {
  matcher: [
    // Match all paths except static files (images, fonts, standalone scripts)
    "/((?!_next/static|_next/image|favicon.ico|scenes/|unicorn-studio|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff|woff2|ttf|eot)$).*)",
  ],
}
