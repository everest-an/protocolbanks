# Manual live-pilot flow (auto-live off)

Small live pilots are **operator-initiated only**. No cron or automated promote
creates a live deployment.

## Preconditions

A wallet can start a live pilot only when all are true:

1. `trading_accounts.status = live` and `agent_approved = true`.
2. Zero open positions and no `pendingTrade` in `state_json` (must be flat
   before switching strategy).
3. No other active `strategy_deployments` for the wallet.
4. Candidate is `runtime_supported`, `strategy_type = logic`, and
   `validation_status` is `provisional` or `validated`. A promoted paper seat
   (`status = screened`, `promotion_status = promoted`) is **not** accepted as a
   waiver — a 7-day / 10-trade paper streak is not validation.
5. Explicit `confirmRisk: true` in the request.
6. `budgetUsd <= LIVE_PILOT_MAX_USD` (default **$10**, hard max $25).

## Endpoint

`GET /api/strategies/live-pilot?candidateId=<uuid>` → preview eligibility,
account state, open positions and cap.

`POST /api/strategies/live-pilot`
```json
{
  "candidateId": "<uuid>",
  "budgetUsd": 10,
  "confirmRisk": true,
  "operatorNote": "manual review 2026-12-22"
}
```
Creates a `strategy_deployments` row with `stage = "live"` and `status =
"active"` (`fundedVia: "validated"`). `resolveAgentForWallet` now loads the
newest active `stage = "live"` deployment for live accounts; legacy live
accounts with no live deployment keep their existing behavior.

## Controls / notes

- `resolveAgentForWallet` labels the runtime strategy `· live pilot`.
- The normal paper deployment route still rejects live accounts.
- To stop a pilot, use the existing deployment stop endpoint or set the
  deployment status to ended/paused; `invalidateAgentForWallet` drops the cached
  runtime strategy.
- This flow does not bypass real-money risk: start with tiny budget, verify
  stops/kill switch, and reconcile fills on Hyperliquid.
