# Open-source launch kit

Use this after the repository rename to `everest-an/protocolbanks`, the
contributor kit merge and the "Start here" Discussion.

**Core message:** Protocol Banks is open source. One credential, one
server-enforced mandate for agent commerce. GPL-3.0 server, MIT SDK. Try a live
order in the sandbox in 30 seconds.

**Canonical links**

| Asset | Link |
|---|---|
| Repository | https://github.com/everest-an/protocolbanks |
| Start here | https://github.com/everest-an/protocolbanks/discussions/27 |
| Good first issues | https://github.com/everest-an/protocolbanks/labels/good%20first%20issue |
| Contributing | https://github.com/everest-an/protocolbanks/blob/main/CONTRIBUTING.md |
| SDK (npm) | https://www.npmjs.com/package/@everestan/protocolbanks-agent-tools |
| Sandbox | https://www.protocolbanks.com/sandbox |
| Agent API | https://www.protocolbanks.com/agent-api |

**Tracked sandbox links:** `?ref=opensource`, `?ref=x`, `?ref=linkedin`,
`?ref=discord`, `?ref=telegram`, `?ref=reddit`, `?ref=hn`.

---

## X / Twitter thread

**1/**

Protocol Banks is now open source.

One credential. One server-enforced mandate for agent commerce. The agent can
buy, pay and trade; it cannot widen the mandate.

GPL-3.0 server, MIT SDK. Try a live order in 30 seconds:
https://www.protocolbanks.com/sandbox?ref=x

**2/**

The problem is not "agents can't pay". It is "nothing enforces what they may pay".

A prompt is not a control. A private key is not a budget.

We moved the policy out of the model and into the server: operations, per-call
cap, daily cap, vendor allowlist, approval threshold, expiry, revoke.

**3/**

What is open:

- server: GPL-3.0-only
- SDK, tool manifest, MCP proxy, examples: MIT
- commerce order model: quote -> delivery proof -> termsHash -> pay -> audit
- sandbox: two disposable keys + a live $1 quote, no wallet

**4/**

The fastest way to see it:

1. open https://www.protocolbanks.com/sandbox?ref=x
2. create the two keys
3. accept the $1 quote as the buyer
4. deliver as the seller
5. read the order back

No signup. No wallet. 24-hour keys.

**5/**

We opened 5 good first issues:

- OpenAI Agents SDK example
- Docker Compose dev stack
- budget reserve/refund tests
- OpenAPI validation in CI
- audit-chain export docs

https://github.com/everest-an/protocolbanks/labels/good%20first%20issue

**6/**

If you build agents, bring your stack and the first vendor you want to control.
We will help scope the adapter or the mandate.

Start here: https://github.com/everest-an/protocolbanks/discussions/27
Discord: https://discord.gg/aBeZEsfXkH
Telegram: https://t.me/protocolbanks

---

## LinkedIn

Protocol Banks is now open source.

Agents can browse, call APIs and pay. What is still missing is the control layer:
who they may buy from, what they may spend, and how a seller proves delivery.

We built that layer and opened it:

- GPL-3.0 server, MIT SDK and examples
- one credential with a server-enforced mandate: operations, per-call cap,
  daily cap, vendor allowlist, approval threshold, expiry, revoke
- non-custodial payments through x402/EIP-3009
- commerce orders with delivery proof and a termsHash
- a sandbox that issues two disposable keys and a live $1 quote in 30 seconds

If you build agents, try the sandbox and tell us what is missing:
https://www.protocolbanks.com/sandbox?ref=linkedin

Repo: https://github.com/everest-an/protocolbanks

---

## Discord / Telegram announcement

**Protocol Banks is open source.** GPL-3.0 server, MIT SDK, MIT examples.

One credential, one server-enforced mandate for agent commerce: per-call and
daily caps, vendor allowlist, approval threshold, revoke, audit trail.

Try the sandbox (no wallet, 30 seconds):
https://www.protocolbanks.com/sandbox?ref=discord

Start here: https://github.com/everest-an/protocolbanks/discussions/27
Good first issues: https://github.com/everest-an/protocolbanks/labels/good%20first%20issue

If you are building an agent and want a mandate for it, post your stack and the
first vendor you want to control. We will help scope it.

---

## Reddit — r/AI_Agents

**Title:** We open-sourced the control layer for agents that buy things

**Body:**

Most "agent payments" demos stop at "the agent has a private key". That is not a
control model.

We open-sourced Protocol Banks: one credential with a policy the server enforces
(operations, per-call cap, daily cap, vendor allowlist, approval threshold,
revoke). Commerce orders bind the seller, amount, token, delivery terms and a
termsHash. Payments are non-custodial: the buyer signs an EIP-3009 authorization
or pays through x402.

There is a no-wallet sandbox that creates two disposable keys and a live $1
quote, then lets you accept as the buyer and deliver as the seller:
https://www.protocolbanks.com/sandbox?ref=reddit

Repo (GPL-3.0 server, MIT SDK): https://github.com/everest-an/protocolbanks
Good first issues: https://github.com/everest-an/protocolbanks/labels/good%20first%20issue

We do not have a formal third-party audit yet; the threat model and known limits
are in the repo. Feedback on the order model and the mandate boundaries is what
we want most.

---

## Reddit — r/mcp

**Title:** Open-source MCP server for agent commerce with a server-enforced spend mandate

**Body:**

The MCP server exposes commerce and payment tools: discover services, create and
accept a quote, record delivery proof, list orders, read seller reputation, plus
a trading-only wallet.

The interesting part is not the tool count. Every key carries a mandate the server
enforces: operations, per-call cap, daily cap, vendor allowlist. The model cannot
widen it; a refusal is final for that request.

Hosted endpoint: https://www.protocolbanks.com/api/mcp
Setup: https://www.protocolbanks.com/mcp
Sandbox: https://www.protocolbanks.com/sandbox?ref=mcp

Repo: https://github.com/everest-an/protocolbanks (GPL-3.0 server, MIT SDK)

---

## Reddit — r/LangChain

**Title:** Open-source tool manifest + sandbox for agents that pay for services

**Body:**

We added a runnable LangChain example for agent commerce: create a sandbox
session, accept a $1 quote as the buyer, deliver as the seller, list the order.
No wallet, no signup.

Repo: https://github.com/everest-an/protocolbanks/tree/main/examples/agent-commerce
Sandbox: https://www.protocolbanks.com/sandbox?ref=langchain

The policy lives on the key, not in the prompt: per-call cap, daily cap, vendor
allowlist, approval threshold, revoke. If you are building a LangGraph agent that
spends, we would like your feedback on the tool shape.

---

## Hacker News (Show HN)

**Title:** Show HN: Protocol Banks – open-source mandate layer for agent commerce

**Body:**

Agents can call APIs, but commerce still needs a control layer: which services
they may buy, how much they may spend, and how a seller proves delivery.

We open-sourced the control plane:

- one credential with a server-enforced mandate (operations, per-call cap, daily
  cap, vendor allowlist, approval threshold, expiry, revoke)
- commerce orders bind seller, buyer, amount, token, delivery terms and a
  termsHash; delivery proof is attached to the order
- non-custodial payments: the buyer signs EIP-3009, or pays through x402; the
  relayer only submits gas
- trading is separate and trading-only: the Hyperliquid agent wallet can place
  and cancel orders, never withdraw
- GPL-3.0 server, MIT SDK and examples

No-wallet sandbox (two keys + a live $1 quote):
https://www.protocolbanks.com/sandbox?ref=hn

Repo: https://github.com/everest-an/protocolbanks
Start here: https://github.com/everest-an/protocolbanks/discussions/27

No formal third-party audit yet; the threat model is in the repo. I would like
feedback on the order model (no escrow yet) and the mandate boundaries.

---

## Guardrails

- Do not say "audit-grade", "unhackable" or "bank-grade". Say "non-custodial,
  server-enforced, hash-chained audit; no third-party audit yet".
- Do not promise mainnet settlement if the treasury is unfunded. The sandbox and
  the API are real; the ME settlement is a separate rail.
- Do not post the same text to every subreddit. Adapt the first line; answer
  questions instead of dropping links.
- One CTA per post. The sandbox is the CTA; the repo is the proof.
