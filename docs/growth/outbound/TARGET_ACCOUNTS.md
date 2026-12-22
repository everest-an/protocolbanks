# 30 target accounts — agent commerce

**How to use:** start with the 10 Priority-1 accounts. Verify the person and the
public route before sending; no invented emails. Use the opener as the first
line of email 1, not the whole email.

**Qualify before a demo (3 questions):**
1. Who executes payments for your agents today — your own keys, a custodian, or
   nothing?
2. What breaks first: a runaway spend, a key leak, or an audit request?
3. Is a per-call cap + vendor allowlist + audit export worth 10 bps, or does it
   have to be free?

A "no" to 3 is information: it means the market wants this bundled, not sold.

---

## Tier A — Agent platforms and frameworks (highest leverage)

| # | Company | Why they fit | Entry point | Opener | Priority |
|---|---|---|---|---|---|
| 1 | **LangChain / LangGraph** | Every LangGraph agent calls tools; no native spend mandate | DevRel / partnerships | "LangGraph agents call tools; there's no mandate between the model and the wallet." | 1 |
| 2 | **CrewAI** | Multi-agent crews need a treasurer role with a hard cap | Founder / BD | "Give the finance agent a wallet it cannot overdraw." | 1 |
| 3 | **Composio** | Tool/MCP integrations include payments; one integration reaches many agents | Partnerships | "Your tool catalog includes payments; add the mandate layer." | 1 |
| 4 | **Lindy** | AI agents execute workflows that buy services | Growth / BD | "Cap what a Lindy agent can spend per run." | 2 |
| 5 | **Relevance AI** | AI workforce; teams need budgets and approvals | Sales | "AI workers need budgets and approvals, not keys." | 2 |
| 6 | **MultiOn** | Web agents complete real transactions | Founder | "Web agents can check out; give them a vendor allowlist." | 2 |
| 7 | **Browserbase** | Browser infrastructure for agents that purchase | DevRel | "Per-session budget for agents that browse and buy." | 2 |
| 8 | **E2B** | Sandboxed runtime; agents run code and call paid APIs | DevRel | "Each sandbox gets a budget, not a key." | 2 |
| 9 | **Zapier** | Agents trigger actions across 7k+ apps, including payments | Partnerships | "Agents trigger 7k+ apps; add a spend guard." | 3 |
| 10 | **n8n** | Workflow automation with AI agents | DevRel / partnerships | "Per-run budget for workflow agents." | 3 |

## Tier B — Agent payment rails and wallets (partners / integrators)

| # | Company | Why they fit | Entry point | Opener | Priority |
|---|---|---|---|---|---|
| 11 | **Coinbase CDP / x402** | Facilitator + AgentKit wallets; needs a mandate and audit layer | CDP partnerships / DevRel | "x402 gives agents a wallet; we give them a mandate and audit." | 1 |
| 12 | **Circle Agent Wallets** | USDC wallets with time-bound limits; complement with vendor allowlist | BD | "Limits are a start; add vendor allowlist and approval." | 1 |
| 13 | **Crossmint** | Agent wallets and checkout with scoped allowances | BD | "Scoped allowances plus mandate semantics and audit." | 1 |
| 14 | **Fireblocks** | Agentic payments suite; MPC wallets and policy | BD | "MPC wallets plus policy templates and receipts." | 1 |
| 15 | **Privy (Stripe)** | Embedded wallets with a policy engine | BD | "Policy engine plus commerce mandate and delivery proof." | 2 |
| 16 | **Turnkey** | Wallet infrastructure and signing policies | BD | "Signing policies plus spend mandate and audit chain." | 2 |
| 17 | **MoonPay PayBox** | Shopping wallet inside assistants | BD | "Shopping agents need human approval and caps." | 3 |
| 18 | **Skyfire** | KYA identity plus agent payments | Founder / BD | "Identity plus spend mandate and audit." | 3 |

## Tier C — Web3 agent teams (design partners)

| # | Company | Why they fit | Entry point | Opener | Priority |
|---|---|---|---|---|---|
| 19 | **Virtuals Protocol** | Tokenized agents with treasuries | Ecosystem / BD | "Agent treasuries need per-agent caps." | 1 |
| 20 | **ElizaOS** | Open-source crypto-native agent framework | DevRel | "Eliza agents need a wallet they can't drain." | 1 |
| 21 | **Fetch.ai** | Agent economy with autonomous transactions | Ecosystem | "Agent commerce needs a mandate layer." | 2 |
| 22 | **Olas / Autonolas** | Autonomous services that earn and spend on-chain | BD | "Agents that earn and spend need treasury controls." | 2 |
| 23 | **Wayfinder** | AI agent for on-chain actions | BD | "Per-action caps and revoke for on-chain agents." | 3 |
| 24 | **Giza** | AI agents for DeFi strategies | BD | "Risk caps and revoke before the agent moves funds." | 3 |

## Tier D — AI-native SaaS and marketplaces (second wave)

| # | Company | Why they fit | Entry point | Opener | Priority |
|---|---|---|---|---|---|
| 25 | **Sierra** | Support agents take actions, including refunds/credits | BD / product | "Support agents issue refunds; cap them." | 2 |
| 26 | **Decagon** | AI support agents with account actions | BD | "Refund limits and approval for support actions." | 2 |
| 27 | **Glean** | Enterprise agents buy data and call paid APIs | Alliances | "Enterprise agents buy data; add budget and audit." | 2 |
| 28 | **Harvey** | Legal agents buy research and data | BD | "Cap research spend per matter." | 3 |
| 29 | **Apify** | 20k+ tools, x402 seller marketplace | Partnerships | "Your sellers accept x402; add the buyer-side mandate." | 2 |
| 30 | **Nevermined** | Agent metering, billing and settlement | BD | "Metering plus spend control before payment." | 3 |

---

## Bench (next 10, after the first 30)

| Company | Why | Entry point |
|---|---|---|
| **Vercel AI SDK** | Tool ecosystem; money is the missing tool category | DevRel |
| **Microsoft AutoGen** | Multi-agent tool use; enterprise distribution | Product / partnerships |
| **Mastra** | TypeScript agent framework, shipping fast | Founder / DevRel |
| **Pydantic AI** | Typed Python agents; strong tool story | DevRel |
| **OpenAI Agents SDK** | Tool/MCP integration path | Partnerships |
| **Google ADK** | Enterprise agent builder; policy + audit angle | Partnerships |
| **Hebbia** | Document AI; paid data calls | BD |
| **Writer** | Enterprise AI workflows | Alliances |
| **Payman** | Bank-side payment agents; human-in-the-loop | BD |
| **Catena Labs** | Agent governance and accounts; possible partner | BD |

## Do not pitch (track as competitors)

**Locus, PolicyLayer, PinkWallet, SpendNod, nEKKUDA.** They sell spend control.
Differentiate on the commerce order model: quote → delivery proof → `termsHash`
→ payment → audit, not just "we have caps too".

## Notes on contact routes

- Use the company's public contact form or the named role on LinkedIn. Do not
  guess an email address.
- For X, verify the handle in the profile before sending; handles change.
- For partner targets (Tier B), ask for the partnerships/BD owner, not support.
- Log every touch in [`target-accounts.csv`](./target-accounts.csv).
