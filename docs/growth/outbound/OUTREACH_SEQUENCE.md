# Outbound sequence — 3 emails, one DM, objections

Send from Everest's own address. Plain text, no images, no deck, one link.
Personalize the first line with something only that company would recognize.
The CTA is always the sandbox, never a "demo call" as the first ask.

**Fields:** `{{first_name}}`, `{{company}}`, `{{agent_use_case}}`,
`{{vendor_example}}`, `{{ref}}` (e.g. `langchain`, `coinbase`, `outbound`).

---

## Email 1 — day 0, the specific observation (≈90 words)

**Subject options**
- `{{company}} agents + a spend cap the model can't widen`
- `a budget your agent can't talk past`
- `the missing layer between {{company}} agents and money`

**Body**

> Hi {{first_name}} —
>
> {{company}} agents can call tools and pay for services, but the limit is
> usually a key with no cap. A prompt is not a control.
>
> We built the mandate layer: one credential, server-enforced per-call and daily
> caps, vendor allowlist, human approval, instant revoke, and a hash-chained
> audit trail.
>
> Try it without a wallet in ~30 seconds:
> https://www.protocolbanks.com/sandbox?ref={{ref}}
>
> Worth 15 minutes to see a $5,000 request get a 403 against a $100 cap?
>
> — Everest
> ProtocolBANKS · protocolbanks.com

---

## Email 2 — day 3, the proof (≈100 words)

**Subject:** `the exact refusal a runaway agent gets`

**Body**

> Hi {{first_name}} —
>
> Short version: the agent asked for $5,000 against a $100 per-call cap. The
> server returned:
>
> `403 {"error":"order of $5000.00 exceeds this key's per-call cap of $100"}`
>
> The money never moved. Same endpoint, same code; the policy lives on the key,
> not in the prompt. Every decision is in the audit log.
>
> We're running a 30-day pilot for **$299**: one agent, up to three vendors, one
> rail, caps set together. Reply with your stack and I'll draft the mandate.
>
> — Everest
> https://www.protocolbanks.com/sandbox?ref={{ref}}

---

## Email 3 — day 7, the close / breakup (≈70 words)

**Subject:** `close the loop?`

**Body**

> Hi {{first_name}} —
>
> I'll stop here. If timing is wrong, tell me the month that works and I'll come
> back then. If someone else owns agent payments at {{company}}, point me at
> them.
>
> We have **3 design-partner slots** (90 days, no platform fee, 10 bps) for teams
> going live with a real budget. Sandbox is here if useful:
> https://www.protocolbanks.com/sandbox?ref={{ref}}
>
> — Everest

---

## LinkedIn / X DM (≈55 words)

> Hi {{first_name}} — quick one: {{company}} agents can pay for tools/APIs, but
> there's no server-enforced spend cap between the model and the wallet. We built
> that layer (per-call/daily caps, vendor allowlist, revoke, audit). 30-second
> sandbox, no wallet: https://www.protocolbanks.com/sandbox?ref={{ref}} — open to
> a 15-min look?

---

## Follow-up after a sandbox key is created (same day)

**Subject:** `saw you created sandbox keys — want the mandate draft?`

> Hi {{first_name}} —
>
> Saw you created sandbox keys. The buyer key accepts the $1 quote; the seller
> key records delivery. If you tell me the real vendor and the cap you'd want,
> I'll turn it into a one-page mandate and you can compare it with your current
> setup. 15 minutes this week?
>
> — Everest

---

## Objections

| Objection | Answer |
|---|---|
| "We'll build it ourselves." | "You can. The work is the policy layer, the receipts, and the 3 a.m. reconciliation. You're buying the boring part, not the idea." |
| "We already have per-key limits." | "Good start. The gap is vendor allowlist, approval threshold, revoke, and an audit export your finance team accepts. Send me your current limits; I'll map them in 15 minutes." |
| "No budget right now." | "The sandbox is free. The $299 pilot is the smallest paid test; if it doesn't earn its place, we stop. No annual lock-in." |
| "We're not a crypto company." | "The platform is non-custodial and the buyer can pay via x402/EIP-3009; card rails are provider-issued. You don't need to hold tokens to use the control layer." |
| "How do we know it's secure?" | "No formal third-party audit yet. We share the threat model, the exact limits, and the audit export; keep the pilot to a budget you're willing to lose until your review is done." |
| "Why not just use Locus / PolicyLayer / PinkWallet?" | "Compare the commerce order model: quote, delivery proof, termsHash, payment tied to the order. If you only need per-call caps, those are fine; if you need delivery-bound commerce and an audit trail, we're built for that." |

---

## Cadence and rules

- Day 0 email 1, day 3 email 2, day 7 email 3. Stop after email 3 unless they
  reply or create a sandbox key.
- One follow-up after a sandbox key, same day. No more than two touches after
  that.
- Send 10 first touches per day, not 100. Personalize the first line; generic
  blasts burn the domain.
- Track `ref` in the sandbox link so replies can be tied to the channel.
- If they reply "not now", ask for the month and set a reminder; don't keep
  pitching.
