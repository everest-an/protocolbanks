/**
 * HTML templates for the Strategy Lab Daily cards (1200x675, rendered @2x).
 * Visual system matches docs/growth/pb-card: #F7F6F3 paper, #111 ink,
 * #B42318 red, #2E7D32 green, grid overlay, framed border, ProtocolBANKS
 * logo mark + wordmark and protocolbanks.com footer.
 */

const esc = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")

export function compactUsd(value, digits = 1) {
  if (!Number.isFinite(value)) return "—"
  const abs = Math.abs(value)
  const sign = value < 0 ? "-" : ""
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(digits)}B`
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(digits)}M`
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(abs >= 1e5 ? 0 : digits)}K`
  if (abs >= 100) return `${sign}$${abs.toFixed(0)}`
  if (abs === 0) return "$0"
  return `${sign}$${abs.toFixed(2)}`
}

export function signedCompactUsd(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—"
  const sign = value > 0 ? "+" : value < 0 ? "-" : ""
  return `${sign}${compactUsd(Math.abs(value), 1)}`
}

export function signedPct(value, digits = 2) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—"
  const sign = value > 0 ? "+" : value < 0 ? "-" : ""
  return `${sign}${Math.abs(value).toFixed(digits)}%`
}

export function fmtUsd(value) {
  if (!Number.isFinite(value)) return "—"
  const abs = Math.abs(value)
  const sign = value < 0 ? "-" : ""
  if (abs >= 1e3) return compactUsd(value, 1)
  return `${sign}$${abs.toFixed(2)}`
}

function shortStyle(style) {
  const text = String(style ?? "")
    .replace("high-frequency / market-making-like", "HFT / market-making")
    .replace("high-frequency directional/scalp", "HFT directional")
    .replace("high-turnover multi-position book", "high-turnover")
    .replace("multi-position portfolio", "multi-position")
    .replace("directional position trader", "directional trader")
    .replace("inactive / withdrawn", "withdrawn")
    .replace("mixed / insufficient data", "mixed data")
  return text
}

function shortReason(reason) {
  const text = String(reason ?? "")
  if (/fallback/i.test(text)) return "fallback baseline"
  if (/fewer than 5 closed trades/i.test(text)) return "<5 closed trades"
  if (/no equity curve/i.test(text)) return "no equity curve"
  return text
}

const BASE_CSS = `
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: 1200px; height: 675px; overflow: hidden; }
  body {
    font-family: -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    background: #F7F6F3; color: #111111; position: relative;
  }
  .grid {
    position: absolute; inset: 0;
    background-image:
      linear-gradient(rgba(17,17,17,0.045) 1px, transparent 1px),
      linear-gradient(90deg, rgba(17,17,17,0.045) 1px, transparent 1px);
    background-size: 48px 48px;
    -webkit-mask-image: radial-gradient(circle at 30% 30%, #000 20%, transparent 78%);
  }
  .frame { position: absolute; inset: 22px; border: 1px solid #D8D5CE; }
  .wrap {
    position: relative; height: 100%; padding: 44px 54px 34px;
    display: flex; flex-direction: column; justify-content: space-between;
  }
  .top { display: flex; align-items: center; justify-content: space-between; }
  .brand { display: flex; align-items: center; gap: 12px; }
  .brand .mark { height: 30px; width: 30px; object-fit: contain; display: block; }
  .brand .word { height: 23px; width: auto; object-fit: contain; display: block; }
  .kicker { font-family: "Cascadia Code", Consolas, monospace; font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; color: #6F6B64; }
  .bot { display: flex; align-items: flex-end; justify-content: space-between; gap: 20px; }
  .url { font-family: "Cascadia Code", Consolas, monospace; font-size: 14px; font-weight: 700; letter-spacing: -0.01em; }
  .foot { font-family: "Cascadia Code", Consolas, monospace; font-size: 10px; letter-spacing: 0.1em; text-transform: uppercase; color: #6F6B64; text-align: right; line-height: 1.5; }
  .eyebrow { font-family: "Cascadia Code", Consolas, monospace; font-size: 11px; letter-spacing: 0.15em; text-transform: uppercase; color: #6F6B64; }
  .panel {
    background: #111111; color: #F7F6F3; border-radius: 12px; border: 1px solid #111;
    box-shadow: 0 22px 50px rgba(17,17,17,0.16); padding: 20px 20px 18px;
    display: flex; flex-direction: column; min-height: 0;
  }
  .ptitle { font-family: "Cascadia Code", Consolas, monospace; font-size: 10px; letter-spacing: 0.16em; text-transform: uppercase; color: #F5C84B; margin-bottom: 12px; }
  .pitem { display: flex; gap: 10px; padding: 10px 0; border-top: 1px solid rgba(255,255,255,0.12); }
  .pitem .num { font-family: "Cascadia Code", Consolas, monospace; font-size: 10px; color: #F5C84B; padding-top: 2px; min-width: 22px; }
  .pitem p { font-size: 12.5px; line-height: 1.45; color: rgba(255,255,255,0.9); }
  .pstat { margin-top: auto; padding-top: 14px; border-top: 1px solid rgba(255,255,255,0.12); font-family: "Cascadia Code", Consolas, monospace; font-size: 10px; letter-spacing: 0.08em; text-transform: uppercase; color: rgba(255,255,255,0.55); }
  .pstat b { display: block; font-family: -apple-system, "Segoe UI", Roboto, Arial, sans-serif; font-size: 30px; letter-spacing: -0.03em; color: #F7F6F3; margin-bottom: 4px; }
  h1 { font-size: 39px; line-height: 1.05; font-weight: 800; letter-spacing: -0.04em; }
  h1 .mark { display: inline; background: #111; color: #F7F6F3; padding: 0 7px; border-radius: 5px; }
  h1 .red { color: #B42318; }
  .sub { margin-top: 10px; font-size: 13px; line-height: 1.45; color: #6F6B64; }
`

function frame({ kicker, logoMark, logoWord, body, foot }) {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"/><style>${BASE_CSS}</style></head>
<body>
  <div class="grid"></div><div class="frame"></div>
  <div class="wrap">
    <div class="top">
      <div class="brand"><img class="mark" src="${logoMark}" alt=""><img class="word" src="${logoWord}" alt="ProtocolBANKS"></div>
      <div class="kicker">${esc(kicker)}</div>
    </div>
    ${body}
    <div class="bot">
      <div class="url">protocolbanks.com/strategy/daily</div>
      <div class="foot">${esc(foot)}</div>
    </div>
  </div>
</body></html>`
}

export function whaleBoardHtml(brief, assets) {
  const whales = brief.whales
  const rows = whales.rows ?? []
  const active = rows.filter((row) => row.equity > 0)
  const maxEquity = Math.max(...rows.map((row) => Math.max(0, row.equity)), 1)
  const headline =
    rows.length === 0
      ? "No tracked whale snapshots yet."
      : whales.top2SharePct !== null && whales.top2SharePct >= 50
        ? `Two books hold <span class="mark">${whales.top2SharePct.toFixed(0)}%</span> of ${compactUsd(whales.totalEquity)} tracked equity.`
        : `${compactUsd(whales.totalEquity)} tracked across ${whales.tracked} Hyperliquid books.`
  const rowHtml = rows
    .slice(0, 8)
    .map((row) => {
      const withdrawn = row.status === "withdrawn"
      const pct = row.equity > 0 ? Math.max(1.5, (row.equity / maxEquity) * 100) : 0
      const pnl = row.monthPnl ?? 0
      const pnlClass = withdrawn ? "warn" : pnl >= 0 ? "pos" : "neg"
      return `<div class="wrow${withdrawn ? " out" : ""}">
        <div class="wlabel">
          <div class="wname">${esc(row.label)}</div>
          <div class="wsub">${esc(row.shortAddress)} · ${esc(shortStyle(row.style))} · ${row.positions} pos</div>
        </div>
        <div class="wbarwrap"><div class="wbar${withdrawn ? " out" : ""}" style="width:${pct}%"></div></div>
        <div class="wvals">
          <div class="weq">${compactUsd(row.equity)}</div>
          <div class="${pnlClass}">${signedCompactUsd(row.monthPnl)} 30d</div>
        </div>
      </div>`
    })
    .join("")
  const insights = (whales.insights ?? []).slice(0, 4)
  const insightHtml = insights.length
    ? insights
        .map(
          (text, i) =>
            `<div class="pitem"><div class="num">0${i + 1}</div><p>${esc(text)}</p></div>`,
        )
        .join("")
    : `<div class="pitem"><div class="num">—</div><p>No public whale snapshots captured yet.</p></div>`
  const body = `
  <style>
    .main { display: grid; grid-template-columns: 1.48fr 0.72fr; gap: 26px; align-items: stretch; flex: 1; min-height: 0; margin: 14px 0 12px; }
    .left { display: flex; flex-direction: column; min-width: 0; }
    .rows { margin-top: 14px; display: flex; flex-direction: column; gap: 7px; }
    .wrow { display: grid; grid-template-columns: 208px 1fr 112px; gap: 10px; align-items: center; }
    .wname { font-size: 12.5px; font-weight: 700; line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .wname .tag { font-family: "Cascadia Code", Consolas, monospace; font-size: 8px; letter-spacing: 0.06em; text-transform: uppercase; color: #B42318; border: 1px solid rgba(180,35,24,0.35); border-radius: 3px; padding: 1px 3px; margin-left: 4px; vertical-align: 1px; }
    .wsub { font-family: "Cascadia Code", Consolas, monospace; font-size: 8.5px; color: #6F6B64; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .wbarwrap { height: 9px; background: #ECE9E2; border-radius: 999px; overflow: hidden; }
    .wbar { height: 100%; background: #111111; border-radius: 999px; }
    .wbar.out { background: #B42318; }
    .wvals { text-align: right; font-family: "Cascadia Code", Consolas, monospace; line-height: 1.2; }
    .weq { font-size: 12.5px; font-weight: 700; color: #111111; }
    .wvals .pos { color: #2E7D32; font-size: 9.5px; }
    .wvals .neg { color: #B42318; font-size: 9.5px; }
    .wvals .warn { color: #B42318; font-size: 9.5px; }
    .wrow.out .weq { color: #6F6B64; }
    .pstat b { color: #F5C84B; }
    .legend { margin-top: 8px; font-family: "Cascadia Code", Consolas, monospace; font-size: 8.5px; letter-spacing: 0.05em; color: #6F6B64; }
  </style>
  <div class="main">
    <div class="left">
      <div class="eyebrow">whale watch · public hyperliquid data · ${esc(brief.date)}</div>
      <h1 style="margin-top:8px;font-size:34px">${headline}</h1>
      <div class="sub">${whales.withEquity} active book${whales.withEquity === 1 ? "" : "s"} · ${whales.withdrawn} at $0 · snapshot ${esc(whales.snapshotDate ?? "—")} · equity bars normalized to the largest book</div>
      <div class="rows">${rowHtml || '<div class="sub">No snapshot rows yet.</div>'}</div>
      <div class="legend">bars = equity · right column = 30d PnL · addresses truncated</div>
    </div>
    <div class="panel">
      <div class="ptitle">what stands out</div>
      ${insightHtml}
      <div class="pstat"><b>${active.length}/${whales.tracked || 0}</b>tracked books with equity</div>
    </div>
  </div>`
  return frame({
    kicker: `[ strategy lab daily · ${brief.date} ]`,
    logoMark: assets.logoMark,
    logoWord: assets.logoWord,
    body,
    foot: "public data · styles inferred · not investment advice",
  })
}

export function strategyBoardHtml(brief, assets) {
  const strategy = brief.strategy
  const rows = strategy.rows ?? []
  const maxAbsRoi = Math.max(...rows.map((row) => Math.abs(row.roiPct ?? 0)), 1)
  const top = strategy.top
  const headline = top
    ? `${esc(top.name)} leads at <span class="mark">${signedPct(top.roiPct)}</span>.`
    : "No rankable paper seat yet."
  const rowHtml = rows
    .slice(0, 8)
    .map((row) => {
      const roi = row.roiPct ?? 0
      const noTrades = row.trades === 0
      const pct = noTrades && roi === 0 ? 0 : Math.max(1.5, (Math.abs(roi) / maxAbsRoi) * 100)
      const barClass = roi >= 0 ? "pos" : "neg"
      const roiClass = noTrades && roi === 0 ? "flat" : roi >= 0 ? "pos" : "neg"
      const subParts = [
        row.family?.replace(/_/g, " "),
        row.mode,
        row.unrankedReason ? shortReason(row.unrankedReason) : `win ${row.winRate.toFixed(1)}%`,
      ].filter(Boolean)
      return `<div class="srow${row.ranked ? "" : " out"}">
        <div class="srank">${row.rank ? `#${row.rank}` : "—"}</div>
        <div class="sname">
          <div class="sname1">${esc(row.name)}</div>
          <div class="ssub">${esc(subParts.join(" · "))}</div>
        </div>
        <div class="sbarwrap"><div class="sbar ${barClass}" style="width:${pct}%"></div></div>
        <div class="smetrics">
          <span class="${roiClass}">${noTrades && roi === 0 ? "—" : signedPct(row.roiPct)}</span>
          <span>${row.trades} trades</span>
          <span>DD ${(row.maxDrawdownPct ?? 0).toFixed(2)}%</span>
        </div>
      </div>`
    })
    .join("")
  const insights = (strategy.insights ?? []).slice(0, 4)
  const insightHtml = insights.length
    ? insights
        .map(
          (text, i) =>
            `<div class="pitem"><div class="num">0${i + 1}</div><p>${esc(text)}</p></div>`,
        )
        .join("")
    : `<div class="pitem"><div class="num">—</div><p>No paper seats tracked yet.</p></div>`
  const body = `
  <style>
    .main { display: grid; grid-template-columns: 1.48fr 0.72fr; gap: 26px; align-items: stretch; flex: 1; min-height: 0; margin: 14px 0 12px; }
    .left { display: flex; flex-direction: column; min-width: 0; }
    h1 { margin-top: 8px; font-size: 36px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .rows { margin-top: 13px; display: flex; flex-direction: column; gap: 6px; }
    .srow { display: grid; grid-template-columns: 30px 178px 1fr 148px; gap: 9px; align-items: center; padding: 5px 0; border-top: 1px solid #E4E2DD; }
    .srank { font-family: "Cascadia Code", Consolas, monospace; font-size: 11px; font-weight: 700; color: #111111; }
    .sname1 { font-size: 12.5px; font-weight: 700; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .ssub { font-family: "Cascadia Code", Consolas, monospace; font-size: 8px; color: #6F6B64; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .sbarwrap { height: 8px; background: #ECE9E2; border-radius: 999px; overflow: hidden; }
    .sbar { height: 100%; border-radius: 999px; }
    .sbar.pos { background: #2E7D32; }
    .sbar.neg { background: #B42318; }
    .smetrics { display: flex; flex-direction: column; align-items: flex-end; font-family: "Cascadia Code", Consolas, monospace; font-size: 8.5px; line-height: 1.35; color: #6F6B64; }
    .smetrics .pos { color: #2E7D32; font-size: 11px; font-weight: 700; }
    .smetrics .neg { color: #B42318; font-size: 11px; font-weight: 700; }
    .smetrics .flat { color: #6F6B64; font-size: 11px; font-weight: 700; }
    .srow.out .sname1, .srow.out .srank { color: #6F6B64; }
    .srow.out .ssub { color: #B42318; }
    .pstat b { color: #F5C84B; }
  </style>
  <div class="main">
    <div class="left">
      <div class="eyebrow">paper league · ${esc(strategy.window)} · closed trades only · ${esc(brief.date)}</div>
      <h1>${headline}</h1>
      <div class="sub">${strategy.rankedSeats} of ${strategy.totalSeats} seats rankable · ${strategy.totalTrades} closed trades · ${signedCompactUsd(strategy.totalNetPnl)} net PnL · fees ${esc(fmtUsd(strategy.totalFees))}</div>
      <div class="rows">${rowHtml || '<div class="sub">No platform paper seats yet.</div>'}</div>
    </div>
    <div class="panel">
      <div class="ptitle">what stands out</div>
      ${insightHtml}
      <div class="pstat"><b>${signedPct(top?.roiPct ?? null)}</b>top seat · ${top ? `${top.trades} closed trades` : "no rankable seat"}</div>
    </div>
  </div>`
  return frame({
    kicker: `[ strategy lab daily · ${brief.date} ]`,
    logoMark: assets.logoMark,
    logoWord: assets.logoWord,
    body,
    foot: "paper only · simulated fills · not investment advice",
  })
}
