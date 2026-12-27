import Link from "next/link"
import { DocBody } from "@/components/docs/doc-body"
import { DOC_PAGES, docHref, otherLocale, type DocLocale, type DocPage } from "@/lib/docs/content"

const LABELS: Record<DocLocale, Record<string, string>> = {
  en: {
    overview: "Overview",
    quickstart: "Quickstart",
    concepts: "Concepts",
    api: "API reference",
    security: "Security",
    docs: "[ docs ]",
    switch: "中文",
    apiLink: "Agent API",
    pricing: "Pricing",
    start: "Create a key",
  },
  zh: {
    overview: "总览",
    quickstart: "快速开始",
    concepts: "概念",
    api: "API 参考",
    security: "安全模型",
    docs: "[ 文档 ]",
    switch: "English",
    apiLink: "Agent API",
    pricing: "价格",
    start: "创建 Key",
  },
}

export function DocsShell({ locale, page }: { locale: DocLocale; page: DocPage }) {
  const labels = LABELS[locale]
  const pages = DOC_PAGES[locale]
  const other = otherLocale(locale)
  const otherHref = docHref(other, page.id)

  const zh = locale === "zh"
  const absUrl = `https://www.protocolbanks.com${docHref(locale, page.id)}`
  const graph: Array<Record<string, unknown>> = [
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: zh ? "首页" : "Home",
          item: zh ? "https://www.protocolbanks.com/zh/docs" : "https://www.protocolbanks.com",
        },
        {
          "@type": "ListItem",
          position: 2,
          name: zh ? "文档" : "Docs",
          item: zh ? "https://www.protocolbanks.com/zh/docs" : "https://www.protocolbanks.com/docs",
        },
        ...(page.id === "overview"
          ? []
          : [{ "@type": "ListItem", position: 3, name: page.title, item: absUrl }]),
      ],
    },
  ]
  if (page.id === "quickstart") {
    const steps = zh
      ? [
          { name: "创建 API Key", text: "在 Settings → API Keys 创建 key；新 key 默认只读，额度为每次 $50、每日 $200。" },
          { name: "读取账户", text: "用 Authorization: Bearer pb_... 调用 GET /api/v1/agent/state，查看账户与生效策略。" },
          { name: "下第一笔纸面订单", text: "在策略上限内调用 POST /api/v1/agent/orders（coin、side、sizeUsd）。" },
          { name: "创建发票或付款", text: "POST /api/v1/agent/invoice 创建付款请求，付款方通过 POST /api/v1/agent/pay 支付。" },
          { name: "决定是否上线", text: "在 Hyperliquid 批准 trading-only 的 agent 钱包（EIP-712 approveAgent）后切换到 live。" },
        ]
      : [
          { name: "Create an API key", text: "Open Settings → API Keys and create a key; new keys start read-only with a $50 per-call and $200 per-day policy." },
          { name: "Read the account", text: "Call GET /api/v1/agent/state with Authorization: Bearer pb_... to see the account and the effective policy." },
          { name: "Place a paper order", text: "Call POST /api/v1/agent/orders with coin, side and sizeUsd inside the policy caps." },
          { name: "Create an invoice or pay", text: "POST /api/v1/agent/invoice creates a payment request; the payer settles it with POST /api/v1/agent/pay." },
          { name: "Decide about live mode", text: "Approve the Hyperliquid trading-only agent wallet (EIP-712 approveAgent) to switch the same code to live." },
        ]
    graph.push({
      "@type": "HowTo",
      name: page.title,
      description: page.description,
      totalTime: "PT5M",
      step: steps.map((step, index) => ({
        "@type": "HowToStep",
        position: index + 1,
        name: step.name,
        text: step.text,
      })),
    })
  }
  const jsonLd = { "@context": "https://schema.org", "@graph": graph }

  return (
    <main className="min-h-screen bg-[#F7F6F3] text-[#111111]">
      <div className="mx-auto w-full max-w-6xl md:border-x border-[#E4E2DD] px-6 md:px-10 py-12 sm:py-16">
        <div className="flex items-center justify-between">
          <Link href={docHref(locale, "overview")} className="font-mono text-[11px] tracking-[0.08em] text-[#6F6B64]">
            {labels.docs}
          </Link>
          <div className="flex items-center gap-4 font-mono text-[11px] tracking-[0.08em] text-[#6F6B64]">
            <Link href="/agent-api" className="hover:text-[#111111] transition-colors">
              {labels.apiLink}
            </Link>
            <Link href="/pricing" className="hover:text-[#111111] transition-colors">
              {labels.pricing}
            </Link>
            <Link href={otherHref} className="hover:text-[#111111] transition-colors">
              {labels.switch}
            </Link>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-10 lg:flex-row">
          <aside className="lg:w-56 lg:shrink-0">
            <nav className="flex flex-wrap gap-x-5 gap-y-2 lg:flex-col lg:gap-1">
              {pages.map((entry) => (
                <Link
                  key={entry.id}
                  href={docHref(locale, entry.id)}
                  className={`rounded-md px-3 py-2 text-sm transition-colors ${
                    entry.id === page.id
                      ? "bg-white font-medium text-[#111111]"
                      : "text-[#6F6B64] hover:text-[#111111]"
                  }`}
                >
                  {labels[entry.id] ?? entry.id}
                </Link>
              ))}
            </nav>
            <Link
              href="/settings/api-keys"
              className="mt-6 hidden lg:inline-flex w-full items-center justify-center rounded-md bg-neutral-900 px-4 py-2.5 text-sm font-medium text-neutral-50 hover:bg-neutral-800 transition"
            >
              {labels.start}
            </Link>
          </aside>

          <article className="min-w-0 flex-1">
            <h1 className="max-w-[30ch] text-3xl sm:text-4xl font-bold tracking-tight leading-[1.1]">{page.title}</h1>
            <p className="mt-5 max-w-[62ch] text-base leading-relaxed text-[#6F6B64]">{page.description}</p>
            <DocBody blocks={page.blocks} locale={locale} />
          </article>
        </div>
      </div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
    </main>
  )
}
