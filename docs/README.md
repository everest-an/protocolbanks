# Documentation Hub

Everything you need to understand, build, and legally operate Protocol Bank —
the control plane for agent commerce. Start here and follow the links.

---

## 📦 Product

| Document | What it covers |
|---|---|
| [PRD v2 — AI Trading](PRD_V2_AI_TRADING.md) | Product spec: positioning, cockpit design, wallet architecture, strategy & risk parameters, implementation status |
| [PRD v3 — Agent Commerce](PRD_V3_AGENT_COMMERCE.md) | Phase 3 strategy: PayAI due diligence, Agent Commerce control plane, x402/card/wallet combination, roadmap and KPIs |
| [Agent Commerce API](AGENT_COMMERCE.md) | Services, quotes, orders, delivery proof, payment binding, disputes, refunds, reputation |
| [AI Spend](ai-spend.md) | Token usage ingestion, per-model/agent/customer/workflow cost, and the Finance/AI dashboard switch |
| [Strategy Lab](strategy-lab.md) | Strategy discovery, provenance, licensing, the gated pipeline, and the sandbox/auto-promotion rules |
| [Strategy validation v2](strategy-validation-v2.md) | Frozen walk-forward protocol, bootstrap/Bonferroni gates, and provisional/validated status |
| [Regime-aware validation](regime-validation.md) | Conditional strategy × regime matrix, manual thresholds and AI suggestions |
| [Lagged chop filter](chop-filter-research.md) | Research-only test of the mean-reversion × chop cell; negative result and limits |
| [Cross-sectional mean reversion](cross-sectional-mean-reversion.md) | Validation-only mirror of cross-sectional momentum; negative Hyperliquid check |
| [Pairs and lead-lag](pairs-leadlag-research.md) | BTC/ETH/SOL pair spreads and BTC→alt lead-lag; negative on Hyperliquid 1h |
| [Model competition](model-competition.md) | Paper-only multi-agent/multi-model seats, leaderboard (BTC benchmark, excess-return ranking) and promotion gates |
| [Strategy principles](strategy-principles.md) | The non-negotiable quant/research rules behind the competition, validation gates and external reporting |
| [Strategy performance & leaderboard](strategy-performance.md) | Unified performance engine, public leaderboard API, and branded CSV/PDF exports |
| [Strategy definitions, profiles & forks](strategy-definitions.md) | StrategyDefinition entity, visibility, definition-only forks, public profile pages and per-strategy reports |
| [Strategy Lab Daily](strategy-daily.md) | Daily whale watch + paper league brief, public page/API and branded chart/post generator |
| [Capacity curve](capacity-curve.md) | Linear market-impact capacity study across real capital sizes; `capacityUsd` gate |
| [Trader Watch](trader-watch.md) | Public Hyperliquid address tracking, style inference, hypotheses and the no-copy-trading limits |
| [Escrow Design](ESCROW_DESIGN.md) | Design-only: contract escrow, roles, interface and legal limits |
| [Product Guide](PRODUCT_GUIDE.md) | **Full functional reference**: every surface, what it does, how to use it, and its limits |
| [Feature Review](FEATURE_REVIEW.md) | **Custody model per feature** (non-custodial vs platform-held), verification status, and the open structural risk |
| [Go-Live Checklist](GO_LIVE_CHECKLIST.md) | Step-by-step first real-money run + troubleshooting |
| [Agent Test Wallet](AGENT_TEST_WALLET.md) | Owner-funded wallet used to verify the live path end to end (address only — key stays in `.env.local`) |
| [Whitepaper](../WHITEPAPER.md) | Product whitepaper: architecture, 3-layer safety model, strategy explanation, roadmap |
| [Usage Guide (live)](https://protocolbanks.com/help) | In-product guide: getting started, cockpit walkthrough, going live, FAQ |

## ⚖️ Legal (read before live trading)

| Document | What it covers |
|---|---|
| [Risk Disclosure](https://protocolbanks.com/risk-disclosure) | **Required reading before live mode**: loss-of-budget, market/tech/regulatory risks |
| [Terms of Service](https://protocolbanks.com/terms) | Non-custodial nature, automated trading terms, no-investment-advice, liability |
| [Privacy Policy](https://protocolbanks.com/privacy) | Data collection, trading data, agent key handling |
| [Legal hub](legal/README.md) | Index of all legal documents |
| [Additional Legal Terms](legal/ADDITIONAL_LEGAL_TERMS.md) | GPL license supplementary terms |

## 🏗️ Engineering

| Document | What it covers |
|---|---|
| [Architecture](ARCHITECTURE.md) | System architecture |
| [Auth System](AUTH_SYSTEM.md) | SIWE + JWT authentication, Shamir secret sharing |
| [Go Services Architecture](GO_SERVICES_ARCHITECTURE.md) | Go microservices (payout-engine, event-indexer, webhook-handler) |
| [Structured Logging](STRUCTURED_LOGGING.md) | Logging conventions |
| [Testing Guide](TESTING_GUIDE.md) | Jest + Playwright + property testing infrastructure |
| [Environment Setup](../ENV_SETUP.md) | Environment variables and configuration |

## 🔐 Security

| Document | What it covers |
|---|---|
| [Security Model](SECURITY.md) | Security architecture overview |
| [Threat Model](SECURITY_THREAT_MODEL.md) | Assets, trust boundaries, and **known limitations** (uncertain orders, ledger drift, key custody) |
| [Security Audits](security/) | Historical audit reports (append-only records) |

## 🔌 API

| Document | What it covers |
|---|---|
| [OpenAPI Spec](api/openapi.yaml) | REST API specification |
| [Agent API contract](api/agent.openapi.json) | OpenAPI 3.1 for the five `/api/v1/agent/*` endpoints — policy schema, error classes, real examples |
| [Postman Collection](api/postman-collection.json) | API examples for Postman |
| [Example Code](examples/) | Node.js and Python integration examples |
| [llms-full.txt (live)](https://protocolbanks.com/llms-full.txt) | Full AI-readable API reference |

## 🗄️ Legacy (payment-era, not maintained)

| Document | What it covers |
|---|---|
| [Legacy Archive](legacy/README.md) | Batch payments, TRON, yield aggregation, enterprise payment flows — retained for the Business feature set |

---

**Repo front door:** [../README.md](../README.md)
**Changelog:** [../CHANGELOG.md](../CHANGELOG.md)

## 🤖 For AI agents & partners

| Document | What it covers |
|---|---|
| [AGENT_API.md](AGENT_API.md) | The programmatic surface: auth, the mandate, execution + commerce + wallet, error semantics, billing |
| [AGENT_CASES.md](AGENT_CASES.md) | Four worked technical cases with real requests and responses — a framework tool with a cap, invoice reconciliation, x402 interop, and the runaway-agent limits |
| [AGENT_TOOLS.md](AGENT_TOOLS.md) | The tool manifest (`@everestan/protocolbanks-agent-tools`) and adapters for the Vercel AI SDK, LangChain, OpenAI and Anthropic |
| [Open client (MIT)](https://github.com/everest-an/protocolbanks-sdk) | SDK, tool manifest, MCP proxy and framework starters — open source |
| [PARTNERS.md](PARTNERS.md) | Partner integration: curl and SDK, the two-layer envelope, sandbox, per-order billing |
| [growth/partner-targets.md](growth/partner-targets.md) | 20 concrete integration targets and the three qualification questions |
| [growth/agent-commerce-launch.md](growth/agent-commerce-launch.md) | Agent commerce launch copy, tracked links and a seven-day plan |
| [growth/community-status.md](growth/community-status.md) | Live X / Discord / Telegram / website status, automations and blockers |
| [growth/neosoul-community-promotion.md](growth/neosoul-community-promotion.md) | NeoSoul community + promotion teardown adapted for ProtocolBANKS |
| [growth/x-article-playbook.md](growth/x-article-playbook.md) | Weekly long-form X Article playbook |
| [growth/outbound/outreach-log-2026-12-23.md](growth/outbound/outreach-log-2026-12-23.md) | First X builder outreach batch (9 personalized replies) |
| [llms.txt](https://protocolbanks.com/llms.txt) / [llms-full.txt](https://protocolbanks.com/llms-full.txt) | Machine-readable summaries for AI crawlers |
| [trading/backtest-findings.md](trading/backtest-findings.md) | What the strategy returns after costs — the honest record behind the positioning |
