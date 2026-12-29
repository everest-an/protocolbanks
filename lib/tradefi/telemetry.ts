import type { TradefiTelemetryEvent, TradefiTelemetryEventType } from "./types"

const STORAGE_KEY = "pb_tradefi_telemetry_v1"
const VISITOR_KEY = "pb_tradefi_visitor_id"
const CONSENT_KEY = "pb_tradefi_telemetry_consent"

function getOrCreateVisitorId(): string {
  if (typeof window === "undefined") return "ssr-visitor"
  try {
    let id = window.localStorage.getItem(VISITOR_KEY)
    if (!id) {
      id =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? `anon_${crypto.randomUUID().slice(0, 12)}`
          : `anon_${Date.now().toString(36)}`
      window.localStorage.setItem(VISITOR_KEY, id)
    }
    return id
  } catch {
    return "anon_ephemeral"
  }
}

export function hasTelemetryConsent(): boolean {
  if (typeof window === "undefined") return false
  try {
    const val = window.localStorage.getItem(CONSENT_KEY)
    // Default consented for anonymous product telemetry unless opted out; never stores wallet or private key.
    return val !== "denied"
  } catch {
    return false
  }
}

export function setTelemetryConsent(allowed: boolean): void {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(CONSENT_KEY, allowed ? "granted" : "denied")
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Record consent-gated anonymous TradeFi funnel event per PRD.md.
 * Strictly excludes private keys and plaintext wallet addresses.
 */
export function trackTradefiEvent(params: {
  type: TradefiTelemetryEventType
  source?: string
  strategyVersion?: string
  dedupeKey?: string
}): TradefiTelemetryEvent | null {
  if (typeof window === "undefined" || !hasTelemetryConsent()) return null

  const event: TradefiTelemetryEvent = {
    eventId:
      params.dedupeKey ||
      (typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`),
    type: params.type,
    visitorId: getOrCreateVisitorId(),
    source: params.source || "direct",
    strategyVersion: params.strategyVersion || "none",
    occurredAtUtc: new Date().toISOString(),
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    const list: TradefiTelemetryEvent[] = raw ? JSON.parse(raw) : []
    if (params.dedupeKey && list.some((item) => item.eventId === params.dedupeKey)) {
      return null
    }
    const next = [event, ...list].slice(0, 100)
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // ignore storage errors
  }

  return event
}

export function getRecordedTelemetryEvents(): TradefiTelemetryEvent[] {
  if (typeof window === "undefined") return []
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as TradefiTelemetryEvent[]) : []
  } catch {
    return []
  }
}
