/**
 * Single-image HTML template for Strategy Lab Daily (1200x1500, 4:5, @2x).
 *
 * One image per post so X shows the full card without multi-image cropping or
 * overlays. Styling mirrors the public /strategy/daily page UI: #F7F6F3 paper,
 * #111 ink, white bordered cards, mono eyebrows, green/red values and the
 * ProtocolBANKS logo mark + wordmark.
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

function shortReason(reason) {
  const text = String(reason ?? "")
  if (/fallback/i.test(text)) return "fallback baseline"
  if (/fewer than 5 closed trades/i.test(text)) return "<5 closed trades"
  if (/no equity curve/i.test(text)) return "no equity curve"
  return text
}

function toneClass(value) {
  if (value === null || value === undefined || !Number.isFinite(value) || value === 0) return "flat"
  return value > 0 ? "pos" : "neg"
}

const CSS = `
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: 1200px; height: 1500px; overflow: hidden; }
  body {
    font-family: -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    background: #F7F6F3; color: #111111; position: relative;
  }
  .frame { position: absolute; inset: 22px; border: 1px solid #E4E2DD; pointer-events: none; }
  .wrap {
    position: relative; height: 100%; padding: 34px 50px 24px;
    display: flex; flex-direction: column;
  }
  .top { display: flex; align-items: center; justify-content: space-between; }
  .brand { display: flex; align-items: center; gap: 12px; }
  .brand .mark { height: 34px; width: 34px; object-fit: contain; display: block; }
  .brand .word { height: 26px; width: auto; object-fit: contain; display: block; }
  .kicker { font-family: "Cascadia Code", Consolas, monospace; font-size: 12px; letter-spacing: 0.14em; text-transform: uppercase; color: #6F6B64; }
  .hero { margin-top: 14px; padding-bottom: 12px; border-bottom: 1px solid #E4E2DD; }
  .eyebrow { font-family: "Cascadia Code", Consolas, monospace; font-size: 10.5px; letter-spacing: 0.14em; text-transform: uppercase; color: #6F6B64; }
  h1 { margin-top: 7px; font-size: 38px; line-height: 1.03; font-weight: 800; letter-spacing: -0.04em; text-transform: uppercase; }
  .heroSub { margin-top: 8px; max-width: 960px; font-size: 14px; line-height: 1.42; color: #6F6B64; }
  .section { margin-top: 22px; }
  .shead { display: flex; align-items: flex-end; justify-content: space-between; gap: 20px; }
  h2 { margin-top: 4px; font-size: 27px; line-height: 1.08; font-weight: 700; letter-spacing: -0.025em; }
  .smeta { display: flex; gap: 10px; font-family: "Cascadia Code", Consolas, monospace; font-size: 10.5px; color: #6F6B64; white-space: nowrap; padding-bottom: 3px; }
  .card { margin-top: 10px; background: #FFFFFF; border: 1px solid #E4E2DD; border-radius: 12px; padding: 7px 20px; }
  .wrow { padding: 8px 0; border-top: 1px solid #E4E2DD; }
  .wrow:first-child { border-top: 0; }
  .wtop { display: flex; align-items: baseline; justify-content: space-between; gap: 14px; }
  .wleft { display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px; min-width: 0; }
  .wname { font-size: 15px; font-weight: 600; color: #111111; }
  .waddr { font-family: "Cascadia Code", Consolas, monospace; font-size: 10.5px; color: #6F6B64; }
  .wtag { font-family: "Cascadia Code", Consolas, monospace; font-size: 8.5px; letter-spacing: 0.08em; text-transform: uppercase; color: #B42318; border: 1px solid rgba(180,35,24,0.35); border-radius: 4px; padding: 1px 5px; }
  .wvals { display: flex; align-items: baseline; gap: 12px; font-family: "Cascadia Code", Consolas, monospace; white-space: nowrap; }
  .weq { font-size: 14px; font-weight: 700; color: #111111; }
  .wpnl { font-size: 11.5px; }
  .wpos { font-size: 10.5px; color: #6F6B64; }
  .wbarwrap { margin-top: 4px; height: 7px; border-radius: 999px; background: #ECE9E2; overflow: hidden; }
  .wbar { height: 100%; border-radius: 999px; background: #111111; }
  .wbar.out { background: #B42318; }
  .wsub { margin-top: 4px; font-size: 10.5px; line-height: 1.3; color: #6F6B64; }
  .obsGrid { margin-top: 10px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  .obs { background: #FFFFFF; border: 1px solid #E4E2DD; border-radius: 12px; padding: 11px 14px; }
  .obsLabel { font-family: "Cascadia Code", Consolas, monospace; font-size: 8.5px; letter-spacing: 0.12em; text-transform: uppercase; color: #6F6B64; }
  .obsText { margin-top: 5px; font-size: 13px; line-height: 1.42; color: #111111; }
  .tableHead, .srow { display: grid; grid-template-columns: 34px 1fr 132px 78px 72px 56px 56px; align-items: center; gap: 8px; }
  .tableHead { padding: 4px 0 3px; font-family: "Cascadia Code", Consolas, monospace; font-size: 8.5px; letter-spacing: 0.1em; text-transform: uppercase; color: #6F6B64; border-bottom: 1px solid #E4E2DD; }
  .tableHead .r, .srow .r { text-align: right; }
  .srow { padding: 7px 0; border-top: 1px solid #E4E2DD; }
  .srow:first-of-type { border-top: 0; }
  .srow.out .sname1, .srow.out .srank { color: #6F6B64; }
  .srank { font-family: "Cascadia Code", Consolas, monospace; font-size: 12.5px; font-weight: 700; }
  .sname1 { font-size: 14.5px; font-weight: 600; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ssub { margin-top: 1px; font-family: "Cascadia Code", Consolas, monospace; font-size: 9px; color: #6F6B64; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .srow.out .ssub.unranked { color: #B42318; }
  .num { font-family: "Cascadia Code", Consolas, monospace; font-size: 11.5px; font-weight: 700; }
  .numSmall { font-family: "Cascadia Code", Consolas, monospace; font-size: 10.5px; color: #6F6B64; }
  .pos { color: #2E7D32; }
  .neg { color: #B42318; }
  .flat { color: #6F6B64; }
  .foot { margin-top: auto; padding-top: 9px; border-top: 1px solid #E4E2DD; display: flex; align-items: flex-end; justify-content: space-between; gap: 20px; }
  .url { font-family: "Cascadia Code", Consolas, monospace; font-size: 13px; font-weight: 700; }
  .disc { font-family: "Cascadia Code", Consolas, monospace; font-size: 9px; letter-spacing: 0.09em; text-transform: uppercase; color: #6F6B64; text-align: right; }
`

function whaleSection(brief) {
  const whales = brief.whales
  const rows = whales.rows ?? []
  const maxEquity = Math.max(...rows.map((row) => Math.max(0, row.equity)), 1)
  const rowHtml = rows
    .slice(0, 8)
    .map((row) => {
      const withdrawn = row.status === "withdrawn"
      const width = row.equity > 0 ? Math.max(2, (row.equity / maxEquity) * 100) : 0
      const pnlClass = withdrawn ? "neg" : toneClass(row.monthPnl)
      const meta = [
        row.style,
        `${row.confidence} confidence`,
        row.topCoin ? `top coin ${row.topCoin}` : null,
        row.equityDelta !== null && Math.abs(row.equityDelta) >= 1
          ? `equity ${row.equityDelta > 0 ? "+" : "-"}${compactUsd(Math.abs(row.equityDelta))} vs prior snapshot`
          : null,
      ]
        .filter(Boolean)
        .join(" · ")
      return `<div class="wrow">
        <div class="wtop">
          <div class="wleft">
            <span class="wname">${esc(row.label)}</span>
            <span class="waddr">${esc(row.shortAddress)}</span>
            ${withdrawn ? '<span class="wtag">withdrawn</span>' : ""}
          </div>
          <div class="wvals">
            <span class="weq">${compactUsd(row.equity)}</span>
            <span class="wpnl ${pnlClass}">30d PnL ${signedCompactUsd(row.monthPnl)}</span>
            <span class="wpos">${row.positions} pos</span>
          </div>
        </div>
        <div class="wbarwrap"><div class="wbar${withdrawn ? " out" : ""}" style="width:${width}%"></div></div>
        <div class="wsub">${esc(meta)}</div>
      </div>`
    })
    .join("")
  const insights = (whales.insights ?? []).slice(0, 3)
  const obs = insights
    .map(
      (text) =>
        `<div class="obs"><div class="obsLabel">observation</div><div class="obsText">${esc(text)}</div></div>`,
    )
    .join("")
  return `<section class="section">
    <div class="shead">
      <div>
        <div class="eyebrow">[ whale watch · public hyperliquid data ]</div>
        <h2>${esc(whales.headline)}</h2>
      </div>
      <div class="smeta"><span>${whales.tracked} tracked</span><span>·</span><span>${whales.withdrawn} at $0</span><span>·</span><span>${compactUsd(whales.totalEquity)} tracked equity</span></div>
    </div>
    <div class="card">${rowHtml || '<div class="wsub">No tracked whale snapshots yet.</div>'}</div>
    ${obs ? `<div class="obsGrid">${obs}</div>` : ""}
  </section>`
}

function strategySection(brief) {
  const strategy = brief.strategy
  const rows = strategy.rows ?? []
  const rowHtml = rows
    .slice(0, 8)
    .map((row) => {
      const roi = row.roiPct ?? 0
      const noTrades = row.trades === 0
      const roiText = noTrades && roi === 0 ? "—" : signedPct(row.roiPct)
      const sub = [
        row.family?.replace(/_/g, " "),
        row.mode,
        row.unrankedReason ? shortReason(row.unrankedReason) : `win ${row.winRate.toFixed(1)}%`,
      ]
        .filter(Boolean)
        .join(" · ")
      return `<div class="srow${row.ranked ? "" : " out"}">
        <div class="srank">${row.rank ? `#${row.rank}` : "—"}</div>
        <div>
          <div class="sname1">${esc(row.name)}</div>
          <div class="ssub${row.unrankedReason ? " unranked" : ""}">${esc(sub)}</div>
        </div>
        <div class="r">
          <div class="num ${toneClass(row.netPnl)}">${signedCompactUsd(row.netPnl)}</div>
          <div class="numSmall ${toneClass(roi)}">ROI ${roiText}</div>
        </div>
        <div class="r numSmall">${(row.maxDrawdownPct ?? 0).toFixed(2)}%</div>
        <div class="r numSmall">${row.winRate.toFixed(1)}%</div>
        <div class="r numSmall">${row.trades}</div>
        <div class="r num">${row.score === null ? "—" : row.score.toFixed(2)}</div>
      </div>`
    })
    .join("")
  const insights = (strategy.insights ?? []).slice(0, 3)
  const obs = insights
    .map(
      (text) =>
        `<div class="obs"><div class="obsLabel">observation</div><div class="obsText">${esc(text)}</div></div>`,
    )
    .join("")
  return `<section class="section">
    <div class="shead">
      <div>
        <div class="eyebrow">[ paper league · ${esc(strategy.window)} · closed trades only ]</div>
        <h2>${esc(strategy.headline)}</h2>
      </div>
      <div class="smeta"><span>${strategy.rankedSeats}/${strategy.totalSeats} rankable</span><span>·</span><span>${strategy.totalTrades} closed trades</span><span>·</span><span>${signedCompactUsd(strategy.totalNetPnl)} net PnL</span></div>
    </div>
    <div class="card">
      <div class="tableHead">
        <div>#</div><div>Strategy</div><div class="r">Net PnL / ROI</div><div class="r">Max DD</div><div class="r">Win %</div><div class="r">Trades</div><div class="r">Score</div>
      </div>
      ${rowHtml || '<div class="wsub">No platform paper seats yet.</div>'}
    </div>
    ${obs ? `<div class="obsGrid">${obs}</div>` : ""}
  </section>`
}

export function dailyBoardHtml(brief, assets) {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"/><style>${CSS}</style></head>
<body>
  <div class="frame"></div>
  <div class="wrap">
    <div class="top">
      <div class="brand"><img class="mark" src="${assets.logoMark}" alt=""><img class="word" src="${assets.logoWord}" alt="ProtocolBANKS"></div>
      <div class="kicker">[ strategy lab daily · ${esc(brief.date)} ]</div>
    </div>
    <div class="hero">
      <div class="eyebrow">[ strategy lab daily ]</div>
      <h1>Whales, rules and<br/>paper traders. One daily read.</h1>
      <div class="heroSub">Server-computed from tracked public Hyperliquid whale snapshots and the paper strategy competition. Public data, paper only, never copy trading or investment advice.</div>
    </div>
    ${whaleSection(brief)}
    ${strategySection(brief)}
    <div class="foot">
      <div class="url">protocolbanks.com/strategy/daily</div>
      <div class="disc">public data · paper only · styles inferred · not investment advice</div>
    </div>
  </div>
</body></html>`
}
