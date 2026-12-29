import type { PerformanceMonthlyPnl, PerformanceSeries } from "@/lib/strategies/performance"

/**
 * Server-rendered SVG/HTML charts for public strategy profiles. Pure functions
 * of the same performance series used by the metrics engine, so the chart can
 * never disagree with the headline numbers. No client JS or chart dependency.
 */

const UP_COLOR = "#2E7D32"
const DOWN_COLOR = "#B42318"
const FLAT_COLOR = "#6F6B64"

function fmtAxisUsd(value: number): string {
  const abs = Math.abs(value)
  const sign = value < 0 ? "-" : ""
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1)}M`
  if (abs >= 10_000) return `${sign}$${(abs / 1_000).toFixed(1)}k`
  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(2)}k`
  return `${sign}$${abs.toFixed(0)}`
}

function fmtUsd(value: number): string {
  const abs = Math.abs(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return value < 0 ? `-$${abs}` : `$${abs}`
}

function fmtDate(iso: string): string {
  return iso.slice(0, 10)
}

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
]

function monthLabel(month: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(month)
  if (!match) return month
  const monthIndex = Number(match[2]) - 1
  if (monthIndex < 0 || monthIndex > 11) return month
  return `${MONTH_NAMES[monthIndex]} ${match[1]}`
}

function equitySourceLabel(source: string): string {
  if (source === "snapshot") return "account equity snapshots"
  if (source === "realized_trades") return "realized-trade equity curve"
  return "no equity curve"
}

export function EquityCurveChart({ series }: { series: PerformanceSeries }) {
  const points = series.points.filter(
    (point) => Number.isFinite(point.v) && Number.isFinite(new Date(point.t).getTime()),
  )
  const W = 720
  const H = 250
  const padL = 66
  const padR = 18
  const padT = 18
  const padB = 30
  const plotW = W - padL - padR
  const plotH = H - padT - padB

  if (points.length < 2) {
    return (
      <div className="rounded-xl border border-[#E4E2DD] bg-white p-6" data-testid="equity-curve-empty">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
            equity curve
          </h3>
          <span className="font-mono text-[10px] text-[#6F6B64]">
            {equitySourceLabel(series.source)}
          </span>
        </div>
        <p className="mt-4 text-sm text-[#6F6B64]">
          {series.source === "none"
            ? "No equity snapshots or realized closed trades in this window yet."
            : "Not enough equity history in this window to plot a curve."}
        </p>
      </div>
    )
  }

  const values = points.map((point) => point.v)
  const rawMin = Math.min(...values)
  const rawMax = Math.max(...values)
  const span = rawMax - rawMin
  const pad = span > 0 ? span * 0.08 : Math.max(1, Math.abs(rawMax) * 0.01)
  let yMin = rawMin - pad
  let yMax = rawMax + pad
  if (series.startingEquity !== null && Number.isFinite(series.startingEquity)) {
    yMin = Math.min(yMin, series.startingEquity - pad * 0.25)
    yMax = Math.max(yMax, series.startingEquity + pad * 0.25)
  }
  if (yMax <= yMin) {
    yMax = yMin + 1
  }

  const times = points.map((point) => new Date(point.t).getTime())
  const t0 = times[0]
  const t1 = times[times.length - 1]
  const xFor = (index: number): number => {
    if (t1 > t0) return padL + ((times[index] - t0) / (t1 - t0)) * plotW
    return padL + (index / Math.max(1, points.length - 1)) * plotW
  }
  const yFor = (value: number): number => padT + ((yMax - value) / (yMax - yMin)) * plotH

  const coords = points.map((point, index) => ({
    x: xFor(index),
    y: yFor(point.v),
  }))
  const linePath = coords
    .map((coord, index) => `${index === 0 ? "M" : "L"}${coord.x.toFixed(1)} ${coord.y.toFixed(1)}`)
    .join(" ")
  const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L${coords[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`

  const firstValue = points[0].v
  const lastValue = points[points.length - 1].v
  const change = lastValue - firstValue
  const stroke = change > 0 ? UP_COLOR : change < 0 ? DOWN_COLOR : FLAT_COLOR
  const gridValues = [0, 0.25, 0.5, 0.75, 1].map((ratio) => yMax - ratio * (yMax - yMin))
  const midIndex = Math.floor((points.length - 1) / 2)

  return (
    <div className="rounded-xl border border-[#E4E2DD] bg-white p-5" data-testid="equity-curve">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
          equity curve
        </h3>
        <span className="font-mono text-[10px] text-[#6F6B64]">
          {fmtUsd(firstValue)} → {fmtUsd(lastValue)} · {equitySourceLabel(series.source)}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-3 h-auto w-full"
        role="img"
        aria-label={`Equity curve from ${fmtDate(points[0].t)} to ${fmtDate(points[points.length - 1].t)}, ${fmtUsd(firstValue)} to ${fmtUsd(lastValue)}`}
      >
        <defs>
          <linearGradient id="equity-curve-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={stroke} stopOpacity="0.16" />
            <stop offset="100%" stopColor={stroke} stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {gridValues.map((value, index) => {
          const y = yFor(value)
          return (
            <g key={index}>
              <line
                x1={padL}
                x2={padL + plotW}
                y1={y}
                y2={y}
                stroke="#E4E2DD"
                strokeWidth="1"
              />
              <text
                x={padL - 8}
                y={y + 3.5}
                textAnchor="end"
                fontSize="10"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                fill="#6F6B64"
              >
                {fmtAxisUsd(value)}
              </text>
            </g>
          )
        })}

        {series.startingEquity !== null && Number.isFinite(series.startingEquity) ? (
          <line
            x1={padL}
            x2={padL + plotW}
            y1={yFor(series.startingEquity)}
            y2={yFor(series.startingEquity)}
            stroke="#111111"
            strokeOpacity="0.35"
            strokeWidth="1"
            strokeDasharray="4 4"
          />
        ) : null}

        <path d={areaPath} fill="url(#equity-curve-fill)" />
        <path
          d={linePath}
          fill="none"
          stroke={stroke}
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        <text
          x={padL}
          y={H - 8}
          fontSize="10"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          fill="#6F6B64"
        >
          {fmtDate(points[0].t)}
        </text>
        <text
          x={xFor(midIndex)}
          y={H - 8}
          textAnchor="middle"
          fontSize="10"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          fill="#6F6B64"
        >
          {fmtDate(points[midIndex].t)}
        </text>
        <text
          x={padL + plotW}
          y={H - 8}
          textAnchor="end"
          fontSize="10"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          fill="#6F6B64"
        >
          {fmtDate(points[points.length - 1].t)}
        </text>
      </svg>

      <p className="mt-1 text-[11px] text-[#6F6B64]">
        {points.length} plotted point{points.length === 1 ? "" : "s"}
        {series.startingEquity !== null ? " · dashed line = starting equity" : ""}
      </p>
    </div>
  )
}

export function MonthlyPnlChart({ months }: { months: PerformanceMonthlyPnl[] }) {
  const shown = months.slice(-12)
  const maxAbs = Math.max(1, ...shown.map((item) => Math.abs(item.pnl)))

  return (
    <div className="rounded-xl border border-[#E4E2DD] bg-white p-5" data-testid="monthly-pnl">
      <h3 className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#6F6B64]">
        monthly realized pnl
      </h3>
      {shown.length === 0 ? (
        <p className="mt-4 text-sm text-[#6F6B64]">
          No closed trades in this window, so there is no monthly PnL to chart.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {shown.map((item) => {
            const width = Math.max(2, (Math.abs(item.pnl) / maxAbs) * 50)
            const positive = item.pnl >= 0
            return (
              <li key={item.month} className="grid grid-cols-[76px_1fr_92px] items-center gap-3">
                <span className="font-mono text-[11px] text-[#6F6B64]">
                  {monthLabel(item.month)}
                </span>
                <span className="relative block h-2.5 rounded-full bg-[#F7F6F3]">
                  <span className="absolute inset-y-0 left-1/2 w-px bg-[#E4E2DD]" aria-hidden="true" />
                  <span
                    className="absolute inset-y-0 rounded-full"
                    style={{
                      width: `${width}%`,
                      left: positive ? "50%" : undefined,
                      right: positive ? undefined : "50%",
                      backgroundColor: positive ? UP_COLOR : DOWN_COLOR,
                    }}
                  />
                </span>
                <span
                  className={`text-right text-xs font-medium tabular-nums ${
                    item.pnl > 0
                      ? "text-[#2E7D32]"
                      : item.pnl < 0
                        ? "text-[#B42318]"
                        : "text-[#111111]"
                  }`}
                >
                  {fmtUsd(item.pnl)}
                  <span className="block text-[10px] font-normal text-[#6F6B64]">
                    {item.trades} trade{item.trades === 1 ? "" : "s"}
                  </span>
                </span>
              </li>
            )
          })}
        </ul>
      )}
      <p className="mt-4 text-[11px] text-[#6F6B64]">
        Closed-trade PnL by UTC month inside the selected window, net of fees and funding.
      </p>
    </div>
  )
}
