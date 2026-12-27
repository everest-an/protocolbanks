import type { Metadata } from "next"
import Link from "next/link"
import {
  ArrowRight,
  BadgeCheck,
  Code2,
  Flame,
  GitBranch,
  MessageSquare,
  ShieldCheck,
  ShoppingBag,
  Terminal,
  Trophy,
  Users,
} from "lucide-react"
import { TrackView } from "@/components/track-view"
import { OG_IMAGE } from "@/lib/seo"

export const metadata: Metadata = {
  title: "Builders Hub: The Agent Mandate Challenge — Protocol Bank",
  description:
    "Ship an agent that buys a service, pays an x402 endpoint or trades inside a server-enforced mandate. Start in the sandbox and complete quests.",
  alternates: { canonical: "https://www.protocolbanks.com/builders" },
  openGraph: {
    images: [OG_IMAGE],
    title: "Builders Hub: The Agent Mandate Challenge — Protocol Bank",
    description:
      "One credential. One server-enforced mandate. Build an agent that can buy, pay and trade — but cannot drain the account.",
    url: "https://www.protocolbanks.com/builders",
    type: "website",
  },
}

const TRACKS = [
  {
    icon: ShoppingBag,
    label: "Commerce",
    title: "Quote → order → delivery → payment",
    body: "Publish a service, accept a quote, record delivery proof and bind the payment to the order. The order carries a termsHash; the payment carries the orderId.",
    href: "/agent-commerce",
    cta: "Browse the directory",
  },
  {
    icon: Terminal,
    label: "x402",
    title: "Sell a paid endpoint to an agent",
    body: "Put an x402 paywall in front of an API, then let an agent discover it, accept the terms and pay. Non-custodial: the buyer signs, the relayer submits gas.",
    href: "/docs/api",
    cta: "Read the payment docs",
  },
  {
    icon: ShieldCheck,
    label: "Trading",
    title: "A trading-only wallet with caps",
    body: "Use the Hyperliquid agent wallet to place and cancel orders. Set per-order and daily caps plus a coin allowlist. The agent cannot withdraw.",
    href: "/agent-api",
    cta: "Read the trading API",
  },
  {
    icon: Code2,
    label: "MCP",
    title: "Put the mandate inside Claude or Cursor",
    body: "Connect the hosted MCP server and let an assistant read state, discover services and open orders under the same server-enforced policy.",
    href: "/mcp",
    cta: "Connect the MCP server",
  },
]

const STEPS = [
  {
    title: "Create two sandbox keys",
    body: "One buyer, one seller. No wallet, no signup. The keys are scoped to read and commerce writes, capped at $50 per call, and expire in 24 hours.",
  },
  {
    title: "Build the smallest real flow",
    body: "Accept the $1 quote, deliver proof, or call an x402 endpoint. One working path is enough. A recorded 403 over the cap is also a valid demo.",
  },
  {
    title: "Record a 60–90 second demo or open the repo",
    body: "Show the agent, the cap, and what happens when it tries to exceed the cap. No fake volume, no screenshots of numbers you cannot reproduce.",
  },
  {
    title: "Submit it",
    body: "Send the repo or video, the chain you used, and the mandate you set. We review every submission and reply with one concrete next step.",
  },
]

const REWARDS = [
  {
    icon: Trophy,
    title: "Featured build",
    body: "We publish the best builds on the site, X and Discord, with your handle and a link to the repo.",
  },
  {
    icon: ShieldCheck,
    title: "Mandate review",
    body: "A 30-minute review of your agent's operations, caps, allowlist and failure modes with the team.",
  },
  {
    icon: BadgeCheck,
    title: "Founding Builder",
    body: "A Discord role and a fast-track application for a design-partner slot when you are ready to go live.",
  },
  {
    icon: MessageSquare,
    title: "Distribution",
    body: "A short write-up of what you built, why the mandate mattered, and what broke. We amplify it; you keep the credit.",
  },
]

const NEWBIE_QUESTS = [
  { task: "Follow @0xPrococolBank on X", points: 100 },
  { task: "Join Telegram and Discord", points: 100 },
  { task: "Create sandbox keys", points: 100 },
  { task: "Complete the $1 quote / first order", points: 200 },
  { task: "Trigger a real 403 over the cap", points: 100 },
  { task: "Publish a service or submit a build", points: 300 },
]

const DAILY_QUESTS = [
  { task: "Daily check-in in Discord #quests", points: 20 },
  { task: "X raid: repost or reply to today's post", points: 50 },
  { task: "Share a build or real refusal", points: 100 },
  { task: "Refer a builder who completes the sandbox", points: 200 },
]

const LADDER = [
  {
    name: "Builder",
    need: "Create sandbox keys and run your first call.",
    perk: "Builder role and a Weekly Picks candidate.",
  },
  {
    name: "Shipper",
    need: "Complete a first order, x402 payment or 403 refusal.",
    perk: "Shipper role and a 30-minute mandate review.",
  },
  {
    name: "Refuser",
    need: "Post a real refusal in Discord #refusal-board.",
    perk: "Refuser role and a shot at the weekly Refusal Board.",
  },
  {
    name: "Founding Builder",
    need: "Submit a build that gets featured.",
    perk: "Founding Builder role and a design-partner fast-track application.",
  },
]

const DISCORD_INVITE = "https://discord.gg/aBeZEsfXkH"
const TELEGRAM_URL = "https://t.me/protocolbanks"
const X_URL = "https://x.com/0xPrococolBank"

const STREAK_BADGES = [
  { month: "Jan", badge: "Sandbox", note: "Two keys and a first call." },
  { month: "Feb", badge: "Order", note: "A quote accepted and delivered." },
  { month: "Mar", badge: "Refusal", note: "A real 403 over the cap." },
  { month: "Apr", badge: "x402", note: "A paid endpoint and a receipt." },
  { month: "May", badge: "Trading-only", note: "Caps, allowlist, no withdrawal." },
  { month: "Jun", badge: "MCP", note: "One mandate inside Claude or Cursor." },
  { month: "Jul", badge: "Audit", note: "Every fill and refusal explained." },
]

const KOC_RULES = [
  "Reward at most one to two posts per person every two weeks. Quality beats volume.",
  "Original work only. No bots, engagement pods, copied threads or AI spam.",
  "Tag @0xPrococolBank and post the build or thread in Discord #koc or #showcase.",
  "Rewards are recognition, distribution, review time and access — no token and no guaranteed cash.",
]

const KOC_TIERS = [
  {
    name: "Builder · Lv1",
    entry: "Post 2–3 genuine builds, sandbox notes or 403s on X and tag @0xPrococolBank.",
    perk: "Weekly Picks candidate and a 30-minute mandate review.",
  },
  {
    name: "Shipper · Lv2",
    entry: "Write a high-impact thread, tutorial, video or real use case.",
    perk: "Site + X + Discord feature, a direct line to the team and design-partner priority.",
  },
  {
    name: "Founding Builder · Lv3",
    entry: "Invited only. Shapes the roadmap and represents the builder community.",
    perk: "Roadmap input, early access and an exclusive Discord role.",
  },
]

const RULES = [
  "Use the real sandbox or API. A mock is fine for the UI, but the payment or refusal must be real.",
  "One submission per builder per month. Quality beats volume.",
  "No fake volume, no wash trading, no token pitches, no airdrop farming.",
  "Do not ask an agent to withdraw, move funds out, or bypass the mandate. That is the one thing the product is designed to refuse.",
  "Open source is preferred but not required. A public demo video is enough.",
  "We may feature your build and quote your write-up with credit. You keep your code and your brand.",
]

const FAQ = [
  {
    q: "Do I need a wallet to start?",
    a: "No. The sandbox issues two disposable keys and a live $1 quote without a wallet or signup. A real payment needs a funded wallet and a signed EIP-3009 authorization.",
  },
  {
    q: "Is there a cash prize or token?",
    a: "No token and no airdrop. The rewards are distribution, a mandate review, a Founding Builder role and a fast-track application for a design-partner slot. We would rather under-promise than turn a build challenge into a farming campaign.",
  },
  {
    q: "Can I submit a trading bot?",
    a: "Yes, if it uses the trading-only Hyperliquid wallet and the server-enforced caps. A bot that asks for withdrawal permission is out of scope.",
  },
  {
    q: "Can I submit a service instead of an agent?",
    a: "Yes. Sellers are half of agent commerce. Publish a service with a scope and price, then show an agent accepting the quote and paying.",
  },
  {
    q: "What does 'design-partner fast track' mean?",
    a: "It is an application, not a guarantee. If your build is a fit, we will scope a 30-day pilot with a real budget and a mandate we set together.",
  },
  {
    q: "How often do you review submissions?",
    a: "Weekly. The monthly demo day is the first Friday. We reply to every complete submission with one concrete next step, even when the answer is 'not yet'.",
  },
]

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ.map((item) => ({
    "@type": "Question",
    name: item.q,
    acceptedAnswer: { "@type": "Answer", text: item.a },
  })),
}

export default function BuildersPage() {
  return (
    <main className="min-h-screen bg-[#F7F6F3] text-[#111111]">
      <TrackView name="builders_view" />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />

      <div className="mx-auto w-full max-w-6xl border-[#E4E2DD] px-6 py-16 md:border-x md:px-10 sm:py-20">
        <section className="grid gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
          <div>
            <p className="font-mono text-[11px] tracking-[0.08em] text-[#6F6B64]">[ builders ]</p>
            <h1 className="mt-4 max-w-3xl text-4xl font-bold uppercase leading-[1.05] tracking-tight sm:text-5xl">
              Build an agent that can&apos;t drain the account.
            </h1>
            <p className="mt-6 max-w-[62ch] text-lg leading-relaxed text-[#6F6B64]">
              The Agent Mandate Challenge: ship an agent that buys a service, pays an x402 endpoint, or
              trades inside a server-enforced mandate. Start with two keys and a live $1 quote. Submit
              the build. Get it in front of the people who need it.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/sandbox"
                className="inline-flex items-center gap-2 rounded-md bg-neutral-900 px-5 py-3 text-sm font-medium text-neutral-50 transition hover:bg-neutral-800"
              >
                Start in the sandbox <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/contact"
                className="inline-flex items-center gap-2 rounded-md border border-[#E4E2DD] bg-transparent px-5 py-3 text-sm transition hover:bg-white"
              >
                Submit a build
              </Link>
            </div>
            <p className="mt-4 font-mono text-[11px] text-[#6F6B64]">
              no wallet · 30 seconds · real API and database
            </p>
            <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 font-mono text-[11px] text-[#6F6B64]">
              <a href="#quests" className="underline underline-offset-4 hover:text-[#111111]">
                Questboard
              </a>
              <a href="#ladder" className="underline underline-offset-4 hover:text-[#111111]">
                Builder Ladder
              </a>
              <a href="#streak" className="underline underline-offset-4 hover:text-[#111111]">
                21-Day Streak
              </a>
              <a href="#koc" className="underline underline-offset-4 hover:text-[#111111]">
                Builder Path (KOC)
              </a>
            </div>
          </div>

          <div className="rounded-xl border border-[#E4E2DD] bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-center justify-between border-b border-[#E4E2DD] pb-3">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                agent terminal
              </span>
              <span className="h-2 w-2 rounded-full bg-[#B42318]" />
            </div>
            <pre className="mt-4 overflow-x-auto font-mono text-[11px] leading-relaxed text-[#111111] sm:text-xs">
{`POST /v1/agent/orders
{ "sizeUsd": 5000 }

403 order of $5000.00 exceeds
this key's per-call cap of $100`}
            </pre>
            <div className="mt-5 rounded-lg border border-[#E4E2DD] bg-[#F7F6F3] p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                the point
              </p>
              <p className="mt-2 text-sm leading-relaxed text-[#111111]">
                The model asked. The server said no. The money never moved.
              </p>
            </div>
          </div>
        </section>

        <section className="mt-16 border-t border-[#E4E2DD] pt-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] tracking-[0.08em] text-[#6F6B64]">[ pick a track ]</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Four ways to show the mandate.</h2>
            </div>
            <Link href="/agent-api" className="text-sm text-[#111111] underline underline-offset-4">
              Read the API
            </Link>
          </div>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {TRACKS.map((track) => {
              const Icon = track.icon
              return (
                <div key={track.label} className="rounded-xl border border-[#E4E2DD] bg-white p-5 sm:p-6">
                  <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                    <Icon className="h-4 w-4" />
                    {track.label}
                  </div>
                  <h3 className="mt-3 text-lg font-semibold">{track.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#6F6B64]">{track.body}</p>
                  <Link
                    href={track.href}
                    className="mt-4 inline-flex items-center gap-1 text-sm font-medium underline underline-offset-4"
                  >
                    {track.cta} <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )
            })}
          </div>
        </section>

        <section className="mt-16 border-t border-[#E4E2DD] pt-10">
          <p className="font-mono text-[11px] tracking-[0.08em] text-[#6F6B64]">[ how to enter ]</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">One working path is enough.</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, index) => (
              <div key={step.title} className="rounded-lg border border-[#E4E2DD] bg-white p-5">
                <p className="font-mono text-[11px] text-[#6F6B64]">0{index + 1}</p>
                <h3 className="mt-2 text-sm font-semibold">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#6F6B64]">{step.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-16 grid gap-6 rounded-2xl border border-[#E4E2DD] bg-white p-6 sm:p-8 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <p className="font-mono text-[11px] tracking-[0.08em] text-[#6F6B64]">[ the refusal board ]</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight">The best demo is a 403.</h2>
            <p className="mt-3 text-sm leading-relaxed text-[#6F6B64]">
              Anyone can show an agent buying something. Show the moment the server stops it. Send us the
              refusal your agent earned — the exact response, the cap you set, and what the agent tried to
              do next. We feature the clearest one every week.
            </p>
            <Link
              href="/contact"
              className="mt-5 inline-flex items-center gap-2 rounded-md bg-neutral-900 px-4 py-2.5 text-sm font-medium text-neutral-50 transition hover:bg-neutral-800"
            >
              Send your refusal <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="space-y-3">
            <div className="rounded-lg border border-[#E4E2DD] bg-[#F7F6F3] p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">example · over cap</p>
              <p className="mt-2 font-mono text-xs leading-relaxed">
                403 order of $5000.00 exceeds this key&apos;s per-call cap of $100
              </p>
            </div>
            <div className="rounded-lg border border-[#E4E2DD] bg-[#F7F6F3] p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">example · wrong rail</p>
              <p className="mt-2 font-mono text-xs leading-relaxed">
                the key can trade and pay, but it cannot withdraw
              </p>
            </div>
            <div className="rounded-lg border border-dashed border-[#C9C6BF] bg-transparent p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">your refusal here</p>
              <p className="mt-2 text-xs leading-relaxed text-[#6F6B64]">
                Real response, real cap, real agent. No invented logs.
              </p>
            </div>
          </div>
        </section>

        <section id="quests" className="mt-16 scroll-mt-24 border-t border-[#E4E2DD] pt-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] tracking-[0.08em] text-[#6F6B64]">[ questboard · season 1 ]</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
                Do the work. Earn reputation, not a token.
              </h2>
            </div>
            <a
              href={DISCORD_INVITE}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-sm text-[#111111] underline underline-offset-4"
            >
              Open #quests on Discord <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-[0.82fr_1.18fr]">
            <div className="rounded-xl border border-[#E4E2DD] bg-white p-5 sm:p-6">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                how it works
              </p>
              <ol className="mt-4 space-y-3 text-sm leading-relaxed text-[#6F6B64]">
                <li>
                  <span className="font-medium text-[#111111]">1. Join Discord.</span> New here? Start
                  with the sandbox in <span className="font-mono text-xs">#start-here</span>.
                </li>
                <li>
                  <span className="font-medium text-[#111111]">2. Do a real task.</span> Create keys,
                  accept the $1 quote, trigger a 403 or publish a build.
                </li>
                <li>
                  <span className="font-medium text-[#111111]">3. Post proof in #quests.</span> Drop the
                  link, screenshot or exact response. A mod checks it and logs your points.
                </li>
              </ol>
              <div className="mt-5 rounded-lg border border-[#E4E2DD] bg-[#F7F6F3] p-4">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                  the fine print
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[#6F6B64]">
                  Season 1 is manual. Points are reputation only — no token, no airdrop, no cash value,
                  no passive income. One account per builder; bots and farming get removed. Referral
                  points only count when the referred builder completes the $1 order.
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-[#E4E2DD] bg-white p-5">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                    newbie quests
                  </span>
                  <span className="font-mono text-[11px] text-[#6F6B64]">one-time</span>
                </div>
                <ul className="mt-4 divide-y divide-[#E4E2DD]">
                  {NEWBIE_QUESTS.map((quest) => (
                    <li key={quest.task} className="flex items-start justify-between gap-4 py-2.5 text-sm">
                      <span className="leading-snug">{quest.task}</span>
                      <span className="shrink-0 font-mono text-xs text-[#6F6B64]">+{quest.points}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl border border-[#E4E2DD] bg-white p-5">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                    daily quests
                  </span>
                  <span className="font-mono text-[11px] text-[#6F6B64]">repeatable</span>
                </div>
                <ul className="mt-4 divide-y divide-[#E4E2DD]">
                  {DAILY_QUESTS.map((quest) => (
                    <li key={quest.task} className="flex items-start justify-between gap-4 py-2.5 text-sm">
                      <span className="leading-snug">{quest.task}</span>
                      <span className="shrink-0 font-mono text-xs text-[#6F6B64]">+{quest.points}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 text-xs leading-relaxed text-[#6F6B64]">
                  Daily quests reset at 00:00 HKT. X raids are always human: repost or reply because
                  you have something to add, never with a bot.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="ladder" className="mt-16 scroll-mt-24 border-t border-[#E4E2DD] pt-10">
          <p className="font-mono text-[11px] tracking-[0.08em] text-[#6F6B64]">[ builder ladder + streak ]</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
            Visible progress, no speculation.
          </h2>

          <div className="mt-6 grid gap-6 lg:grid-cols-[0.92fr_1.08fr]">
            <div className="grid gap-3 sm:grid-cols-2">
              {LADDER.map((step, index) => (
                <div key={step.name} className="rounded-xl border border-[#E4E2DD] bg-white p-5">
                  <p className="font-mono text-[11px] text-[#6F6B64]">LV {index + 1}</p>
                  <h3 className="mt-2 text-base font-semibold">{step.name}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#6F6B64]">{step.need}</p>
                  <p className="mt-3 border-t border-[#E4E2DD] pt-3 text-xs leading-relaxed text-[#111111]">
                    {step.perk}
                  </p>
                </div>
              ))}
              <p className="text-xs leading-relaxed text-[#6F6B64] sm:col-span-2">
                Roles are granted manually in Season 1 after proof is checked. A role never expires
                because you stopped posting; we would rather have a quiet builder than a farming loop.
              </p>
            </div>

            <div id="streak" className="scroll-mt-24 rounded-xl border border-[#E4E2DD] bg-white p-5 sm:p-6">
              <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                <Flame className="h-4 w-4" /> the 21-day builder streak
              </div>
              <h3 className="mt-3 text-xl font-semibold tracking-tight">
                One badge a month. Seven months. No token.
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#6F6B64]">
                In Discord, post at least 3 useful messages a day and complete 21 days in a calendar
                month. Season 1 starts January 2027 and is spot-checked by a mod. The reward is that
                month&apos;s Mandate Badge, a Discord role and priority for Weekly Picks.
              </p>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {STREAK_BADGES.map((badge) => (
                  <div
                    key={badge.month}
                    className="flex items-start gap-3 rounded-lg border border-[#E4E2DD] bg-[#F7F6F3] p-3"
                  >
                    <span className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                      {badge.month}
                    </span>
                    <div>
                      <p className="text-sm font-medium">{badge.badge}</p>
                      <p className="text-xs leading-relaxed text-[#6F6B64]">{badge.note}</p>
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-4 text-xs leading-relaxed text-[#6F6B64]">
                &ldquo;Useful&rdquo; means a question, answer, build update or real refusal — not
                &ldquo;gm&rdquo; farming. There is no airdrop multiplier attached to a badge.
              </p>
            </div>
          </div>
        </section>

        <section
          id="koc"
          className="mt-16 scroll-mt-24 rounded-2xl border border-[#E4E2DD] bg-white p-6 sm:p-8"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] tracking-[0.08em] text-[#6F6B64]">
                [ the builder path · koc ]
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
                Turn what you build into distribution.
              </h2>
            </div>
            <Users className="hidden h-6 w-6 text-[#6F6B64] sm:block" />
          </div>
          <p className="mt-3 max-w-[72ch] text-sm leading-relaxed text-[#6F6B64]">
            KOC is not a paid shill program. It is for builders who are already using the sandbox or
            API and can explain what worked, what broke and what the 403 taught them. Every Friday we
            pick one build and one refusal from that week — anyone can be featured, whether or not
            they are in a tier.
          </p>

          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {KOC_TIERS.map((tier) => (
              <div key={tier.name} className="rounded-xl border border-[#E4E2DD] bg-[#F7F6F3] p-5">
                <h3 className="text-sm font-semibold">{tier.name}</h3>
                <p className="mt-3 text-xs leading-relaxed text-[#6F6B64]">
                  <span className="font-mono uppercase tracking-[0.1em] text-[#111111]">entry · </span>
                  {tier.entry}
                </p>
                <p className="mt-3 border-t border-[#E4E2DD] pt-3 text-xs leading-relaxed text-[#6F6B64]">
                  <span className="font-mono uppercase tracking-[0.1em] text-[#111111]">perk · </span>
                  {tier.perk}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
                the rules
              </p>
              <ul className="mt-3 grid gap-2 text-sm leading-relaxed text-[#6F6B64] sm:grid-cols-2">
                {KOC_RULES.map((rule) => (
                  <li key={rule} className="flex gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#111111]" />
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-wrap gap-3 lg:justify-end">
              <a
                href={DISCORD_INVITE}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-md bg-neutral-900 px-4 py-2.5 text-sm font-medium text-neutral-50 transition hover:bg-neutral-800"
              >
                Post in #koc <ArrowRight className="h-4 w-4" />
              </a>
              <a
                href={X_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-md border border-[#E4E2DD] px-4 py-2.5 text-sm transition hover:bg-[#F7F6F3]"
              >
                Tag @0xPrococolBank
              </a>
            </div>
          </div>
        </section>

        <section className="mt-16 border-t border-[#E4E2DD] pt-10">
          <p className="font-mono text-[11px] tracking-[0.08em] text-[#6F6B64]">[ community ]</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Build in public with us.</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            <a
              href={DISCORD_INVITE}
              target="_blank"
              rel="noopener noreferrer"
              className="group rounded-xl border border-[#E4E2DD] bg-white p-5 transition hover:border-[#111111]"
            >
              <div className="flex items-center justify-between">
                <MessageSquare className="h-5 w-5" />
                <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
              </div>
              <h3 className="mt-3 text-sm font-semibold">Discord</h3>
              <p className="mt-1 text-sm leading-relaxed text-[#6F6B64]">
                #quests, #koc, #showcase and #refusal-board. Daily check-ins and weekly picks.
              </p>
            </a>
            <a
              href={TELEGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="group rounded-xl border border-[#E4E2DD] bg-white p-5 transition hover:border-[#111111]"
            >
              <div className="flex items-center justify-between">
                <Users className="h-5 w-5" />
                <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
              </div>
              <h3 className="mt-3 text-sm font-semibold">Telegram</h3>
              <p className="mt-1 text-sm leading-relaxed text-[#6F6B64]">
                Daily quests, X raids and build updates in @protocolbanks.
              </p>
            </a>
            <a
              href={X_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="group rounded-xl border border-[#E4E2DD] bg-white p-5 transition hover:border-[#111111]"
            >
              <div className="flex items-center justify-between">
                <Trophy className="h-5 w-5" />
                <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
              </div>
              <h3 className="mt-3 text-sm font-semibold">X</h3>
              <p className="mt-1 text-sm leading-relaxed text-[#6F6B64]">
                Daily builds, 403 cards and the weekly long-form Article at @0xPrococolBank.
              </p>
            </a>
          </div>
        </section>

        <section className="mt-16 border-t border-[#E4E2DD] pt-10">
          <p className="font-mono text-[11px] tracking-[0.08em] text-[#6F6B64]">[ what you get ]</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Distribution, not a token.</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {REWARDS.map((reward) => {
              const Icon = reward.icon
              return (
                <div key={reward.title} className="rounded-lg border border-[#E4E2DD] bg-white p-5">
                  <Icon className="h-5 w-5" />
                  <h3 className="mt-3 text-sm font-semibold">{reward.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#6F6B64]">{reward.body}</p>
                </div>
              )
            })}
          </div>
        </section>

        <section className="mt-16 grid gap-8 border-t border-[#E4E2DD] pt-10 lg:grid-cols-2">
          <div>
            <p className="font-mono text-[11px] tracking-[0.08em] text-[#6F6B64]">[ rules ]</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight">Keep it real.</h2>
            <ul className="mt-4 space-y-3 text-sm leading-relaxed text-[#6F6B64]">
              {RULES.map((rule) => (
                <li key={rule} className="flex gap-2">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#111111]" />
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="font-mono text-[11px] tracking-[0.08em] text-[#6F6B64]">[ faq ]</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight">Before you build.</h2>
            <div className="mt-4 space-y-3">
              {FAQ.map((item) => (
                <details key={item.q} className="group rounded-lg border border-[#E4E2DD] bg-white p-4">
                  <summary className="cursor-pointer list-none text-sm font-medium">
                    {item.q}
                  </summary>
                  <p className="mt-2 text-sm leading-relaxed text-[#6F6B64]">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="mt-16 rounded-2xl border border-[#E4E2DD] bg-white p-6 sm:p-10">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-mono text-[11px] tracking-[0.08em] text-[#6F6B64]">[ start here ]</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
                Two keys. One quote. One refusal.
              </h2>
              <p className="mt-2 max-w-[58ch] text-sm leading-relaxed text-[#6F6B64]">
                Run the buyer and seller side against the real API. Then show us the cap your agent could
                not cross.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/sandbox"
                className="inline-flex items-center gap-2 rounded-md bg-neutral-900 px-5 py-3 text-sm font-medium text-neutral-50 transition hover:bg-neutral-800"
              >
                Create sandbox keys <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/contact"
                className="inline-flex items-center gap-2 rounded-md border border-[#E4E2DD] px-5 py-3 text-sm transition hover:bg-[#F7F6F3]"
              >
                Talk to us
              </Link>
            </div>
          </div>
        </section>

        <div className="mt-10 flex flex-wrap items-center gap-5 text-sm text-[#6F6B64]">
          <Link href="/agent-commerce" className="underline underline-offset-4">
            Agent Commerce directory
          </Link>
          <Link href="/mcp" className="underline underline-offset-4">
            MCP server
          </Link>
          <a
            href="https://github.com/everest-an/protocol-banks---web3/tree/main/examples/agent-commerce"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 underline underline-offset-4"
          >
            <GitBranch className="h-3.5 w-3.5" /> runnable examples
          </a>
          <Link href="/pricing" className="underline underline-offset-4">
            Pricing
          </Link>
        </div>
      </div>
    </main>
  )
}
