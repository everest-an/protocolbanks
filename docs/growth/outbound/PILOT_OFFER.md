# ProtocolBANKS — 30-Day Agent Spending Control Pilot

**One page. Send as a PDF or paste into the email body.**

## The problem

Your agent can call tools, browse, and pay. But the only thing between a runaway
loop and your balance is a private key with no limits. A prompt is not a control.
You need a mandate the **server** enforces.

## What you get

- **One credential per agent** with a server-enforced mandate: allowed
  operations, per-transaction cap, daily/monthly cap, vendor allowlist, expiry.
- **Human approval** above a threshold, and **instant revoke**. A refused
  request is final for that request.
- **Delivery-bound commerce**: quote → accept → deliver proof → pay → complete,
  with a `termsHash` tying payment to the order.
- **Non-custodial payments**: the buyer signs an EIP-3009 authorization or pays
  through x402. We never hold the balance.
- **Audit trail**: every decision and payment in a hash-chained log, exportable
  for finance and security review.
- **Sandbox in under a minute**, same API as production.

## Pilot scope (30 days)

- 1 agent, up to 3 vendors, 1 payment rail (x402/EIP-3009, or card via a
  provider).
- We set the mandate together; you keep the keys and the funds.
- Weekly usage + refusal report. A 30-minute review on day 30.
- **Success criteria**: 100% of agent payments inside the mandate; zero
  unapproved vendors; first payment in under one day; audit export accepted by
  your finance/security reviewer.

## Pricing

- **$299 for 30 days.** If you continue, we credit it toward your first month.
- Then **Builder $199/mo** (3 keys, live trading and commerce, $500 per call,
  $5,000 per day) or **Growth $999/mo** (10 keys, $2,500 per call, $50,000 per
  day, per-key coin allowlists, priority support). **Scale from $4,999/mo** for
  custom mandates and an SLA.
- **8 bps** on executed notional without a plan, invoiced monthly. No setup fee.
- **3 design-partner slots**: 90 days, no platform fee, 8 bps, white-glove
  onboarding and roadmap input. For teams that will go live with a real budget.

## Security and limits (honest)

- Non-custodial: no customer funds, no private keys, no card issuance.
- Enforcement is server-side; the model cannot widen the mandate.
- Hash-chained audit log; export available on request.
- **No formal third-party audit yet.** We will share the threat model and the
  exact limits. Keep the pilot to the budget you are willing to lose until your
  own review is complete.

## Start

1. Create sandbox keys (no wallet, ~30 seconds):
   **https://www.protocolbanks.com/sandbox**
2. Reply with your agent stack and the first vendor you want to control.
3. We send a one-page mandate draft and book a 20-minute onboarding slot.

ProtocolBANKS · Everest Holdings Group Co., Limited · https://www.protocolbanks.com
