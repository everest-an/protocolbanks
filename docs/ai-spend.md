# AI spend (token cost)

Protocol Bank can join AI token cost to the same owner, agent, customer and
workflow dimensions used by the spending mandate. The dashboard switch at
**Analytics → Finance / AI** shows the result. This is an enterprise reporting
feature; it does not touch wallet balances, payments, cards or trading.

## What is stored

Only usage metadata:

- provider and model
- uncached input, cached input and output token counts
- cost in USD (reported by the caller or computed from the price book)
- optional `agentId`, `customer`, `workflow`
- `occurredAt`, `idempotencyKey` and a small metadata object

Prompts, completions, provider API keys and message content are not accepted.

## Ingest usage

`POST /api/ai-usage`

Authentication (one of):

- `Authorization: Bearer pb_…` — a user API key with `write` permission
- `Authorization: Bearer agent_…` — an agent key; the agent is inferred
- a SIWE session (used by the dashboard and scripts)

A single record or `{ "records": [...] }` with up to **500** records is accepted.

```bash
curl -X POST https://www.protocolbanks.com/api/ai-usage \
  -H "Authorization: Bearer pb_your_key" \
  -H "Content-Type: application/json" \
  -d '{
    "records": [{
      "provider": "anthropic",
      "model": "claude-sonnet-4-5",
      "inputTokens": 120000,
      "cachedInputTokens": 80000,
      "outputTokens": 18000,
      "customer": "acme",
      "workflow": "support-triage",
      "agentId": "your-agent-uuid",
      "occurredAt": "2026-12-12T09:00:00Z",
      "idempotencyKey": "req_01"
    }]
  }'
```

### Fields

| Field | Required | Notes |
|---|---|---|
| `provider` | yes | `anthropic`, `openai`, `google`, `deepseek`, `mistral`, … |
| `model` | yes | e.g. `claude-sonnet-4-5`, `gpt-4.1-mini` |
| `inputTokens` | no | Uncached input tokens |
| `cachedInputTokens` | no | Cached input tokens, priced separately |
| `outputTokens` | no | Output/completion tokens |
| `costUsd` | no | Your authoritative cost. Required when the model is not in the price book |
| `occurredAt` | no | ISO timestamp; defaults to now. Rejects future timestamps and anything older than 2 years |
| `agentId` | no | Must belong to the authenticated owner / match an agent key |
| `customer` | no | Free-form account label, max 120 chars |
| `workflow` | no | Free-form workflow label, max 120 chars |
| `idempotencyKey` | no | Unique per owner; retries with the same key are skipped |
| `metadata` | no | Small JSON object; do not put prompt text here |

`inputTokens` means **uncached** input. If your provider reports total input
including cached tokens, subtract the cached count first.

### Cost

`costUsd` is authoritative. When omitted, the server uses
`lib/ai-usage/pricing.ts` (`AI_PRICE_BOOK_VERSION`), a reference table of
published per-million-token rates. Unknown models are rejected rather than
silently priced at zero. Cached input is 10% of input for Anthropic and 50% for
other providers in the fallback table; send `costUsd` to use committed rates.

## Read the summary

`GET /api/ai-usage/summary?days=30` (SIWE session)

Returns totals, a zero-filled daily series, and breakdowns by model, agent,
customer and workflow. The dashboard uses the same endpoint.

```json
{
  "days": 30,
  "totals": {
    "costUsd": 612.4,
    "requests": 6731,
    "inputTokens": 4800000,
    "cachedInputTokens": 1200000,
    "outputTokens": 2100000,
    "totalTokens": 8100000
  },
  "daily": [{ "date": "2026-12-01", "costUsd": 18.2, "requests": 201, "tokens": 327600 }],
  "models": [{ "key": "anthropic / claude-sonnet-4-5", "label": "anthropic / claude-sonnet-4-5", "costUsd": 336.82, "requests": 3702, "tokens": 4455000, "share": 55 }],
  "agents": [],
  "customers": [],
  "workflows": []
}
```

## Database and tenancy

- Table: `ai_usage_records`
- Migration: `scripts/045_ai_usage.sql` (idempotent)
- RLS policy: `lower(owner_address) = lower(current_setting('app.wallet', true))`
- Indexes: `(owner_address, occurred_at)`, `(owner_address, agent_id)`,
  `(owner_address, customer)`
- Unique: `(owner_address, idempotency_key)`; Postgres allows multiple NULL keys

Apply the migration with:

```bash
npx prisma db execute --file scripts/045_ai_usage.sql --schema prisma/schema.prisma
```

## Limits

- 500 records per request; 2,000,000,000 tokens and $1,000,000 per record.
- No rollup table yet. The summary aggregates on read; for very high-volume
  accounts the next step is a daily rollup keyed by owner/dimension.
- This is reporting, not enforcement. Budget enforcement remains in the agent
  mandate and `agent_budgets`.
