# ProtocolBANKS AI-assisted security audit - 2026-12-31

**Auditor:** DeepSeek V4.1 Flash (AI agent) - code review, automated tests and production smoke checks  
**Base revision:** `570bd34f` (main) + fixes in this PR  
**Scope:** Next.js API routes, auth/session/API-key middleware, payments/acquiring/invoice/payment-link flows, webhooks, TradeFi paper stack, cron endpoints, RLS layer, dependency tree, production configuration (read-only)  
**Classification:** Public report. No credentials, private keys or exploitable secrets are included.

> This is an **AI-assisted security audit**, not an accredited third-party penetration test or formal certification. It combines static review of the repository, targeted runtime tests, unit/integration tests and read-only production checks. It cannot prove the absence of all vulnerabilities.

## Executive summary

- **0 critical open** findings in the scope reviewed.
- **10 issues were fixed in this pass:** 4 high, 5 medium and 1 low severity (including invoice IDOR, invoice-export stored XSS, payment-link data exposure/IDOR, acquiring-order paid-status forgery, the AI-demo payment bypass, webhook redirect SSRF, and the legacy header-trust auth helper).
- **1 high-severity architectural gap remains open:** production database RLS is not enabled (`RLS_MODE` unset; default `off`), so tenant isolation currently depends on application-layer checks. See AUD-09.
- **Remaining open items:** 1 high, 2 medium, 5 low and 1 informational/config item (tracked below; none are known unauthenticated critical exploits, but they should be scheduled).
- **Dependency audit:** `pnpm audit --prod` reports **0 critical / 0 high / 10 moderate / 1 low** (down from 6 critical / 91 high when the TradeFi V0.3 review started).
- Positive controls verified: JWT/session-based auth on `withAuth` routes, header-only auth rejected, agent policy caps and atomic spend reservations, sandbox key restrictions, MCP auth on state-changing tools, HMAC-verified webhooks with timing-safe compare, cron secret protection, no tracked private keys/secrets, and no obvious SQL injection in reviewed queries.

## Findings fixed in this pass

| ID | Severity | Location | Issue | Fix |
|---|---|---|---|---|
| AUD-01 | **High** | `app/api/invoice/route.ts` | Any authenticated wallet could `PATCH /api/invoice` with an arbitrary `invoiceId` and mark another user's invoice `paid` or overwrite `tx_hash` (IDOR / financial-record forgery). | `PATCH` now requires the signed-link signature (body `signature` or `?sig=`) matching the stored HMAC, validates status against an allowlist, requires a 64-hex `tx_hash` when supplied, and limits fields. `GET` uses a constant-time signature check. Production no longer fabricates a fallback invoice when the DB write fails. |
| AUD-02 | **High** | `app/api/invoice/export/route.ts` | Stored XSS in the printable invoice HTML: `merchant_name`, `description`, `metadata.customerName/customerEmail`, `memo`, `category`, `chain_id`, etc. were interpolated unescaped and served as `text/html` on the app origin. A signed invoice link opened by a payer could run script on protocolbanks.com. | All interpolated invoice fields are HTML-escaped before rendering; signature check is constant-time and required for real invoices; demo fallback is disabled in production. |
| AUD-03 | **High** | `app/api/acquiring/payment-links/route.ts` | `GET` without auth listed all payment links and returned full rows including `signature`, `metadata`, `webhook_url`; `PATCH`/`DELETE` checked only that the caller was logged in, so any wallet could edit/delete any link by `linkId` (IDOR + capability leakage). | Public single-link checkout reads return a safe projection excluding `signature`, `metadata`, `webhook_url`, `merchant_id` and `success_message`. Listing requires auth and is scoped to links whose recipient is the authenticated wallet (owners receive the signature for management). `PATCH`/`DELETE` require either recipient-wallet ownership or the link's signed capability (`signature`/`sig`); PATCH uses a field whitelist, status allowlist and URL scheme checks. `redirect_url`/`logo_url` are validated as http(s). |
| AUD-04 | **High** | `app/api/acquiring/orders/[orderNo]/route.ts` | `PATCH` with any authenticated wallet could mark **any merchant's order** paid by supplying an arbitrary 64-hex `tx_hash`; `markAcquiringOrderPaid` accepted it without on-chain verification. | `PATCH` now verifies the authenticated session owns the order's merchant via `lib/acquiring/merchant-auth.ts`. `status: "paid"` is rejected with `409`; settlement must go through the existing on-chain `/verify` endpoint. Other status transitions are allowlisted. Public `GET` strips `notify_url`, `payer_address` and internal row id. |
| AUD-05 | **Medium** | `app/api/acquiring/payment-links/track/route.ts` | Unauthenticated `GET` exposed payer addresses/tx hashes for any `linkId`; unauthenticated `POST event:"payment"` let anyone increment `total_payments`/`total_amount` with arbitrary amounts. | `GET` now requires the link's signed capability; `POST` validates fields and no longer trusts client-reported payments for counters - they are stored as `payment_reported` events only. Full server-side on-chain verification for payment-link stats is tracked as AUD-13. |
| AUD-06 | **Medium** | `app/api/test/ai-demo/route.ts` | Public demo endpoint allowed `x-test-mode: true` to skip HTTP 402 payment in production, and its GET advertised that bypass. | Bypass is now restricted to `NODE_ENV !== "production"`; GET advertises test mode disabled in production. |
| AUD-07 | **Medium** | `lib/services/webhook-trigger-service.ts`, `lib/services/agent-webhook-service.ts`, `lib/acquiring/settlement.ts`, `lib/security/url-safety.ts` | Outbound webhook deliveries used default redirect-following; an allowed public URL returning a 302 to an internal/metadata address could turn webhook delivery into SSRF (and response bodies are visible in delivery history). The static URL guard also missed IPv4-mapped IPv6 and several special-use IPv4 ranges. | All delivery fetches now use `redirect: "manual"`; 3xx responses are treated as failed deliveries. The URL guard now rejects credentials in URLs, localhost/internal suffixes, loopback/private/CGNAT/link-local/metadata/documentation/benchmarking/multicast/reserved IPv4 ranges, and IPv6 loopback/IPv4-mapped/ULA/link-local/multicast/special prefixes. DNS-rebinding residual is tracked under AUD-17. |
| AUD-08 | **Low** | `lib/middleware/rate-limit.ts`, `middleware.ts`, `lib/middleware/api-key-auth.ts` | Rate/allowlist identity used client-controlled `x-wallet-address`/`x-user-address` headers first and preferred `x-forwarded-for`; rotating headers bypassed limits. | Limiters now key on platform IP headers only (`x-real-ip`, then first `x-forwarded-for`). API-key IP allowlist and usage logging also prefer `x-real-ip`. The store remains in-memory per instance (see AUD-12). |
| AUD-10 | **Medium** | `lib/api-auth.ts` | `getAuthenticatedAddress()` trusted `x-wallet-address`/`x-user-address` headers and `?wallet=` as an authenticated address. It currently only selects Rango demo vs real mode, but was a latent auth bypass if reused. | Now accepts only a verified Bearer JWT (`AI_JWT_SECRET`) or the httpOnly session cookie; client headers/query params are ignored. |
| AUD-11 | **Medium** | `lib/middleware/api-key-auth.ts` | `ApiKey.rate_limit_per_minute` / `rate_limit_per_day` were stored but not enforced by `withAPIKeyAuth`. | Added per-key fixed-window enforcement before the handler executes, returning `429` with `Retry-After` (covers `pb_` and `agent_` keys). This limiter is in-process per instance; see AUD-12 for the distributed residual. |

Regression tests added/updated: `__tests__/api/invoice-security.test.ts`, `__tests__/api/acquiring-payment-links.route.test.ts`, `__tests__/api/acquiring-payment-links-track.route.test.ts`, `__tests__/api/acquiring-orders.route.test.ts`, `lib/__tests__/url-safety.test.ts`, `lib/__tests__/rate-limit-hardening.test.ts`.

## Open findings and residual risks

| ID | Severity | Area | Finding | Recommended action |
|---|---|---|---|---|
| AUD-09 | **High** | Database isolation | Production has no `RLS_MODE` (defaults to `off` in `lib/rls/scoped-prisma.ts`). The app connects as `prisma_migration` (bypasses RLS); tenant isolation currently relies on every route's WHERE clauses and the `withAuth`/`withApiKeyAuth` wrappers. One missed filter would expose cross-tenant data. | Stage `RLS_MODE=enforce`, run the existing RLS isolation checks and full test suite, verify raw SQL/system routes are explicitly `runAsSystem`, then roll out to production. Add CI against a role-scoped database. |
| AUD-12 | Medium | Public resource endpoints / distributed limiter | Heavy unauthenticated read endpoints (`/api/balance`, `/api/aevum/verify`, `/api/acquiring/orders/[orderNo]/verify`, test/demo endpoints) can trigger multiple RPC calls; middleware and per-key rate limiting remain in-process per instance, and `x-real-ip` trust depends on the platform overwriting client-supplied headers. | Use Redis-backed distributed limits, add quotas/auth for expensive endpoints if not needed publicly, and confirm the platform sets/overwrites `x-real-ip` and `x-forwarded-for` at the edge. |
| AUD-13 | Medium | Payment verification | Payment-link payment stats are no longer client-incremented, but full on-chain verification of reported payment-link transactions is not implemented. Signed invoice `PATCH paid` is capability-gated but still self-attested (no on-chain check). | Verify ERC-20/TRC-20 transfer recipient, amount, chain and tx-hash reuse server-side before marking paid or incrementing counters. |
| AUD-14 | Low | Browser hardening | CSP allows `'unsafe-inline'` and `'unsafe-eval'` for scripts; `X-XSS-Protection` is legacy. | Move to nonce-based CSP with Next.js, drop `unsafe-eval` in production where possible, and remove the legacy header. |
| AUD-15 | Low | Production config | The pulled production env has truthy demo flags (`ALLOW_DEMO_MODE=Demo`, `NEXT_PUBLIC_ALLOW_DEMO_MODE=protocolbanks.com/demo`); code that checks only `!== 'false'` treats demo fallbacks as enabled. Production gates were added for invoice export and AI-demo bypass, but the config should be cleaned. | Set explicit production values (`false`) after verifying no demo UI depends on them; audit remaining demo branches. |
| AUD-16 | Low | TradeFi DB privilege | Prisma Postgres restricted superuser cannot `GRANT`/`REVOKE`; TradeFi runtime uses the direct migration URL as schema owner. New schemas have no `PUBLIC` usage and privileged functions are not reachable by `PUBLIC`, but database-level least privilege is not achieved. | Move TradeFi raw-SQL runtime to a dedicated non-superuser repository/role or proxy when the database provider supports ACL management. |
| AUD-17 | Low | Webhook SSRF (DNS) | URL validation checks literals and redirects are disabled, but a public hostname resolving to a private IP (DNS rebinding) could still pass the static check. | Resolve DNS in the delivery path and reject loopback/private/link-local/metadata ranges at connect time (or use an egress proxy with allowlist). |
| AUD-18 | Info | Admin config | Admin analytics falls back to a hardcoded owner wallet when `ADMIN_WALLETS` is unset, and `ADMIN_WALLETS` is not present in the pulled production env. | Require an explicit `ADMIN_WALLETS` environment variable in production and document key rotation. |
| AUD-19 | Low | Production secrets/config | The pulled production env does not include `AI_JWT_SECRET` (or legacy `JWT_SECRET`), so SIWE JWT signing/verification fails closed until configured; wallet-JWT APIs will error while cookie-session routes still work. Confirm the Vercel environment actually matches the pulled file before relying on this observation. | Configure a strong random `AI_JWT_SECRET` in Vercel production/preview/development, rotate if ever exposed, and re-run auth smoke checks. |

## Controls verified as sound

- **Authentication middleware:** `requireAuth` derives identity only from a Bearer JWT (`AI_JWT_SECRET`) or the httpOnly session cookie; an address header alone returns 401, mismatch returns 403, and `ALLOW_INSECURE_HEADER_AUTH` is absent in production. The legacy `lib/api-auth.ts` helper now uses the same verified credentials only.
- **Agent API:** `withAgentAuth` enforces key permissions, policy ops/caps/coin allowlist, plan clamping, sandbox-key path restrictions, and atomic daily spend reservations with release on failure. Sandbox keys cannot pay/trade/complete. Per-key minute/day limits are now enforced before handlers run.
- **MCP:** state-changing tools (payments, invoices, commerce, balance, trading control) call `requireAuth`; public tools are read-only quote/token information.
- **Cron:** all cron routes use `verifyCronAuth`; `CRON_SECRET` is configured in production.
- **Webhooks:** inbound cross-chain and Rain webhooks verify HMAC with timing-safe comparison; callback signatures are timestamp-bound; outbound deliveries disable redirects and the static URL guard blocks private/reserved IPv4 and IPv6 literals.
- **Secrets:** no private keys/API tokens found in tracked source; `.env*` files are not tracked. Historical testnet evidence contains only public addresses/hashes.
- **SQL:** reviewed raw SQL calls use parameterized values or validated/allow-listed identifiers; no user-controlled string interpolation found in reviewed Prisma raw calls.
- **TradeFi:** direct Postgres URL resolver skips `prisma+postgres://`; new schemas have no `PUBLIC` usage; subject-GUC functions are not public-reachable; per-user rate limiting added; public leader IDs are pseudonymized; no private keys or mainnet claims.
- **Dependencies:** Next.js 15.5.31, xlsx 0.20.3, zod 4.6.7 and pnpm overrides; `pnpm audit --prod` reports 0 critical / 0 high / 10 moderate / 1 low (remaining are deep transitive tooling/wallet/queue chains).

## Testing and evidence

- `npx tsc --noEmit` - clean.
- Full Jest - **146 suites passed, 1,684 tests passed, 6 skipped, 0 failed** (`--runInBand --forceExit`), including new invoice security, payment-link authorization/tracking, acquiring-order authorization, URL-safety, rate-limit and legacy-auth tests.
- ESLint on changed files - **0 errors** (warnings are pre-existing `no-explicit-any`/hook-deps warnings).
- Manual/retest evidence (read-only or disposable): auth header-only rejection, payment-link public projection and signature gating, invoice PATCH signature gate and HTML escaping, order PATCH paid rejection, TradeFi production smoke (`/api/tradefi/v1/strategies?kind=rules` 200, cron market tick live).
- Production checks were read-only (env key inspection without exposing values, HTTP smoke requests, database schema inspection).

## Limitations

- AI code review and tests can miss logic flaws, business-logic abuse, race conditions and infrastructure/provider issues.
- I did not perform full browser E2E against every authenticated flow, load testing, or an independent third-party penetration test.
- `RLS_MODE` remains off until a controlled staging rollout proves compatibility; that is the main residual architectural risk.
- Findings should be re-tested after any change to auth, payment, webhook or invoice/payment-link code.

## Disclosure

Reported for transparency after fixing the high-severity issues listed above. Please report new issues privately to the ProtocolBANKS maintainers (or via the repository security contact) rather than opening a public exploit issue.
