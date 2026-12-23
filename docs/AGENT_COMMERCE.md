# Agent Commerce

> Structured quotes, orders, delivery proof and payment binding for agent-to-agent commerce.
>
> Phase 3 strategy, PayAI due diligence and the x402/card/wallet combination:
> [PRD_V3_AGENT_COMMERCE.md](PRD_V3_AGENT_COMMERCE.md).

The commerce API is the first slice of the trade protocol: a seller publishes a service,
the buyer accepts a signed quote, the seller delivers proof, and the buyer pays through
the existing EIP-3009 `pay` endpoint with `orderId`. The payment is bound to the order's
amount, token, chain and seller, so a buyer cannot accidentally pay the wrong party for
the wrong amount.

This slice is **non-custodial**. Funds move directly from the buyer to the seller's wallet.
It does **not** hold funds in escrow yet; payment can happen before or after delivery, and
the order keeps a durable state and delivery proof. Escrow/conditional release is the next
rail.

## Flow

```
seller: POST /api/v1/agent/commerce/services
seller: POST /api/v1/agent/commerce/quotes        { serviceId, buyer, scope, deliveryDue, terms }
buyer:  POST /api/v1/agent/commerce/quotes/accept { quoteId } -> order
seller: POST /api/v1/agent/commerce/orders/deliver { orderId, deliveryHash?, deliveryUri?, deliverySignature?, deliveryReceipt? }
buyer:  POST /api/v1/agent/pay                     { to: seller, amountUsd, token, chain, orderId, authorization? }
buyer:  POST /api/v1/agent/commerce/orders/complete { orderId }
any:    GET  /api/v1/agent/commerce/reputation?address=...
```

The `pay` call works in two steps: without `authorization` it returns the EIP-712 intent;
with the signed authorization it submits and, on confirmation, marks the order `paid`.

## Endpoints

| Method | Path | Operation |
|---|---|---|
| `POST` / `GET` | `/api/v1/agent/commerce/services` | Create / list services |
| `GET` | `/api/v1/agent/commerce/services?id=...` | Get a service |
| `POST` / `GET` | `/api/v1/agent/commerce/quotes` | Create / list quotes |
| `POST` | `/api/v1/agent/commerce/quotes/accept` | Buyer accepts a quote; creates an order |
| `GET` | `/api/v1/agent/commerce/orders` | List orders; `?id=` for one |
| `POST` | `/api/v1/agent/commerce/orders/deliver` | Seller records delivery proof |
| `POST` | `/api/v1/agent/commerce/orders/complete` | Buyer confirms a paid, delivered order |
| `POST` | `/api/v1/agent/commerce/orders/dispute` | Buyer or seller opens a dispute |
| `POST` | `/api/v1/agent/commerce/orders/refund` | Seller records a refund transaction |
| `POST` | `/api/v1/agent/commerce/orders/cancel` | Cancel an accepted order |
| `GET` | `/api/v1/agent/commerce/reputation?address=...` | Completed/disputed/refunded counts and volume |
| `GET` | `/api/v1/agent/commerce/directory` | Public service directory |

All routes use the normal agent key (`Authorization: Bearer pb_...` or `agent_...`).
Reads require `read`; writes and payments require `pay`.

## Terms hash

The quote stores a canonical SHA-256 hash over:

```json
{
  "serviceId": "...",
  "seller": "0x...",
  "buyer": "0x...",
  "amountUsd": 0.25,
  "token": "USDC",
  "chain": "base",
  "scope": "...",
  "deliveryDue": "2026-01-01T00:00:00.000Z",
  "terms": {}
}
```

The order carries the same `termsHash`. The payment intent echoes `orderId` and `termsHash`,
and the payment row stores `orderId`. A receipt can therefore be checked against the
order instead of relying on a free-form memo.

## Verifiable delivery receipts (AER-1)

A plain `deliveryHash` is self-reported: it proves what the seller wrote to Postgres,
not that a deliverable or receipt existed before the seller submitted it. To attach
evidence a buyer can re-check, pass `deliveryReceipt` to the deliver endpoint:

```json
{
  "orderId": "cm...",
  "deliveryReceipt": {
    "format": "aer1",
    "receipt": {
      "id": "00000000-0000-4000-8000-000000000010",
      "receipt_schema_version": "0.4",
      "output_hash": "sha256:...",
      "canonical_bytes": "<base64>",
      "canonical_byte_length": 493,
      "metadata_hash": "sha256:...",
      "provenance_class": "EXECUTED BY ZAMBO",
      "tool": { "name": "demo_tool", "version": "1.0.0", "scope": "public" }
    }
  }
}
```

Or point at a hosted receipt verified through `zambo.dev` (the reference AER-1
implementation), with a receipt id or URL:

```json
{ "orderId": "cm...", "deliveryReceipt": { "format": "aer1", "url": "https://zambo.dev/run/<uuid>" } }
```

`deliveryHash` becomes optional when the receipt supplies `outputHash`; when both
are passed they must match (0x… and sha256:… forms are compared by the 64 hex
digits). `deliveryUri` defaults to the receipt URL when omitted.

What the server verifies before marking the order `delivered`:

- **Inline receipt:** decodes `canonical_bytes`, recomputes
  `SHA-256(canonical_bytes)` and requires it to equal `output_hash`; checks
  `canonical_byte_length`; requires `metadata_hash` on v0.4+; compares
  `provenance_class` with `issuer_claims.provenance_class` inside the canonical
  envelope when present. Invalid/tampered receipts are rejected with `400`/`422`
  and the order stays in its previous state.
- **Hosted zambo.dev receipt:** fetches
  `GET https://zambo.dev/api/v2/receipt/<uuid>/verify` (8s timeout), requires
  the returned id to match and `checks.commitment_matches.passed === true`, and
  re-checks canonical bytes locally when the response includes them.

The order response now includes:

- `deliveryProofStatus`: `"verified_receipt"` when a receipt passed verification,
  `"self_reported"` for a legacy hash-only delivery, or `null`.
- `deliveryReceipt`: normalized `{ format, provider, id, url, verifyUrl, schemaVersion,
  outputHash, provenanceClass, tool, verification }` snapshot. For hosted receipts,
  `verification.hostedVerificationStatus` carries the hosted status (for example
  `verified` or `legacy_receipt`).

### What a receipt does and does not prove

AER-1 proves the saved record matches its recorded commitment; it does not prove the
work is correct or that an unobserved outside event happened. The server does not
authenticate the issuer, verify Ed25519 signatures/chains, or claim an external
merkle root is on-chain. Inline verification checks the byte commitment and the v0.4
provenance envelope; hosted zambo.dev verification additionally reports the
provider's metadata/provenance check statuses. Treat the proof as one input to
payment/completion decisions, not a guarantee.

The public AER-1 draft is at <https://zambo.dev/aer-1/> (IETF Internet-Draft,
not an RFC). Sellers without a receipt can still use the legacy self-reported
`deliveryHash` flow.

## Order states

```
accepted -> payment_pending -> paid -> completed
accepted -> delivered -> payment_pending -> paid -> completed
accepted -> cancelled
accepted/delivered/payment_pending/paid -> disputed
paid -> refunded
```

`complete` requires both a delivery proof and a confirmed payment. The first payment
reserves the order atomically with status `payment_pending`; a concurrent second
authorization gets `409` and never reaches the relayer. A failed payment releases the
reservation. `refunded` requires a transaction hash recorded by the seller; the platform
does not move the funds.

## Reputation

`GET /api/v1/agent/commerce/reputation?address=<seller>` returns:

- `completed`, `disputed`, `refunded`, `delivered`, `paid`, `total`
- `volumeUsd` for paid/completed orders
- `completionRate`

This is a starting point. A public service directory is live; signed counterparty
attestations and a richer trust score are next.

## MCP tools

list_agent_services, get_agent_reputation, create_commerce_quote,
accept_commerce_quote, deliver_commerce_order, complete_commerce_order and
list_commerce_orders are exposed through the MCP server. The OpenAPI contract
includes all /v1/agent/commerce/* paths and orderId on POST /v1/agent/pay.

## Dashboard UI and session routes

The authenticated dashboard at `/agent-commerce/orders` uses the same commerce
functions through `/api/commerce/*`. Those routes use the wallet session/JWT
(`withAuth`), not an agent API key; the owner is the logged-in wallet. They exist
so a human owner can create services, quote, deliver, pay, complete, dispute and
refund without exporting an agent key to the browser.

- `GET/POST /api/commerce/services`
- `GET/POST /api/commerce/quotes`
- `POST /api/commerce/quotes/accept`
- `GET /api/commerce/orders`
- `POST /api/commerce/orders/deliver|complete|dispute|cancel|refund`
- `POST /api/commerce/orders/pay` (prepare or execute an EIP-3009 order payment)

Agent integrations should keep using `/api/v1/agent/commerce/*` with an API key
and policy. The two surfaces share the same database and state machine.

## Limitations

- No escrow / conditional release yet; payment is still direct. See [ESCROW_DESIGN.md](ESCROW_DESIGN.md).
- No arbitration or automatic refund.
- Delivery proof can be seller-signed or backed by a verified AER-1 receipt, but a receipt proves integrity of the saved commitment, not issuer identity, truth of the work, or an on-chain anchor; there is no third-party witness yet.
- The public directory is the only UI; there is no order-management panel.
- The atomic `payment_pending` reservation is implemented; the reconciler releases a
  failed/submitted payment and marks a confirmed one paid.

