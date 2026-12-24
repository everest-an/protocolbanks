import { createHash } from "crypto"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SHA256 = /^sha256:[0-9a-f]{64}$/i
const SHA256_PREFIXED = /^(?:sha256:|0x)([0-9a-f]{64})$/i
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/
const ZAMBO_HOST = "zambo.dev"

export class DeliveryReceiptError extends Error {
  status: number
  constructor(message: string, status = 422) {
    super(message)
    this.name = "DeliveryReceiptError"
    this.status = status
  }
}

export type DeliveryReceiptInput = {
  format?: "aer1"
  receipt?: unknown
  id?: string
  url?: string
  verifyUrl?: string
}

export type NormalizedDeliveryReceipt = {
  format: "aer1"
  provider: "inline" | "zambo"
  id: string
  url: string | null
  verifyUrl: string | null
  schemaVersion: string | null
  outputHash: string
  canonicalByteLength: number | null
  metadataHash: string | null
  provenanceClass: string | null
  tool: Record<string, string> | null
  issuedAt: string | null
  status: string | null
  canonicalBytes: string | null
  verification: {
    integrity: "verified"
    source: "inline" | "zambo_hosted"
    commitmentMatches: true
    hostedVerificationStatus: string | null
    provenanceBinding: string | null
    metadataBinding: string | null
    issuerAuthenticated: false
    verifiedAt: string
    note: string
  }
}

type VerifyOptions = {
  fetchImpl?: typeof fetch
  baseUrl?: string
  now?: () => Date
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value)
}

function unwrapReceipt(value: unknown): Record<string, unknown> {
  if (!isRecord(value)) throw new DeliveryReceiptError("receipt must be an AER-1 receipt object", 400)
  // Accept a raw MCP tool result too: { result: { _receipt: {...} } } or { _receipt: {...} }.
  if (isRecord(value._receipt)) return value._receipt
  if (isRecord(value.result) && isRecord(value.result._receipt)) return value.result._receipt
  return value
}

function sha256Prefixed(hex: string): string {
  return `sha256:${hex.toLowerCase()}`
}

/** Compare a legacy deliveryHash (0x… or sha256:…) with a receipt outputHash. */
export function hashesMatch(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false
  const left = a.trim().match(SHA256_PREFIXED)
  const right = b.trim().match(SHA256_PREFIXED)
  return !!left && !!right && left[1].toLowerCase() === right[1].toLowerCase()
}

export function normalizeReceiptHash(value: string): string | null {
  const match = value.trim().match(SHA256_PREFIXED)
  return match ? sha256Prefixed(match[1]) : null
}

function parseTool(value: unknown): Record<string, string> | null {
  if (typeof value === "string" && value.trim()) return { name: value.trim() }
  if (!isRecord(value)) return null
  const name = typeof value.name === "string" ? value.name.trim() : ""
  if (!name) return null
  const result: Record<string, string> = { name }
  if (typeof value.version === "string" && value.version.trim()) result.version = value.version.trim()
  if (typeof value.scope === "string" && value.scope.trim()) result.scope = value.scope.trim()
  return result
}

function parseReceiptTool(receipt: Record<string, unknown>): Record<string, string> | null {
  const tool = parseTool(receipt.tool)
  if (tool) return tool
  if (Array.isArray(receipt.tools)) {
    const first = receipt.tools.find((item) => typeof item === "string" && item.trim())
    if (typeof first === "string") return { name: first.trim() }
  }
  return null
}

function isoOrNull(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

function schemaIsLegacy(version: string | null): boolean {
  if (!version) return true
  const match = version.match(/^(\d+)\.(\d+)/)
  if (!match) return false
  const major = Number(match[1])
  const minor = Number(match[2])
  return major === 0 && minor < 4
}

function schemaRequiresMetadata(version: string | null): boolean {
  if (!version) return false
  const match = version.match(/^(\d+)\.(\d+)/)
  if (!match) return false
  const major = Number(match[1])
  const minor = Number(match[2])
  return major > 0 || minor >= 4
}

function decodeCanonicalBytes(value: unknown): { base64: string; bytes: Buffer } {
  if (typeof value !== "string" || !value.length) {
    throw new DeliveryReceiptError("receipt.canonical_bytes is required for inline verification", 400)
  }
  const base64 = value.replace(/\s+/g, "")
  if (base64.length % 4 !== 0 || !BASE64.test(base64)) {
    throw new DeliveryReceiptError("receipt.canonical_bytes is not valid base64", 400)
  }
  return { base64, bytes: Buffer.from(base64, "base64") }
}

/**
 * Verify an inline AER-1 receipt without a network call.
 *
 * This checks the byte commitment: SHA-256(canonical_bytes) must equal output_hash,
 * and canonical_byte_length must match when present. For v0.4+ receipts we also
 * compare the declared provenance_class with issuer_claims.provenance_class inside
 * canonical_bytes when that envelope field is present. metadata_hash, issuer keys,
 * signatures and chains are not authenticated offline here.
 */
export function verifyAer1ReceiptObject(input: unknown, now: () => Date = () => new Date()): NormalizedDeliveryReceipt {
  const receipt = unwrapReceipt(input)
  const id = typeof receipt.id === "string" ? receipt.id.trim() : ""
  if (!UUID.test(id)) throw new DeliveryReceiptError("receipt.id must be a UUID", 400)

  const schemaVersion =
    typeof receipt.receipt_schema_version === "string" && receipt.receipt_schema_version.trim()
      ? receipt.receipt_schema_version.trim()
      : null

  const hashAlgorithm =
    typeof receipt.hash_algorithm === "string" && receipt.hash_algorithm.trim()
      ? receipt.hash_algorithm.trim().toLowerCase()
      : "sha256"
  if (hashAlgorithm !== "sha256") {
    throw new DeliveryReceiptError("receipt.hash_algorithm must be sha256", 400)
  }

  const rawOutputHash = typeof receipt.output_hash === "string" ? receipt.output_hash.trim() : ""
  if (!SHA256.test(rawOutputHash)) {
    throw new DeliveryReceiptError("receipt.output_hash must be sha256:<64 hex>", 400)
  }
  const outputHash = rawOutputHash.toLowerCase()

  const { base64, bytes } = decodeCanonicalBytes(receipt.canonical_bytes)
  const computed = createHash("sha256").update(bytes).digest("hex")
  const expected = outputHash.slice("sha256:".length)
  if (computed !== expected) {
    throw new DeliveryReceiptError(
      `receipt integrity check failed: SHA-256(canonical_bytes) is sha256:${computed}, receipt.output_hash is ${outputHash}`,
      422
    )
  }

  let canonicalByteLength: number | null = null
  if (receipt.canonical_byte_length !== undefined && receipt.canonical_byte_length !== null) {
    if (!Number.isInteger(receipt.canonical_byte_length) || Number(receipt.canonical_byte_length) < 0) {
      throw new DeliveryReceiptError("receipt.canonical_byte_length must be a non-negative integer", 400)
    }
    canonicalByteLength = Number(receipt.canonical_byte_length)
    if (canonicalByteLength !== bytes.length) {
      throw new DeliveryReceiptError(
        `receipt integrity check failed: canonical_byte_length is ${canonicalByteLength}, decoded bytes are ${bytes.length}`,
        422
      )
    }
  } else {
    canonicalByteLength = bytes.length
  }

  let metadataHash: string | null = null
  if (receipt.metadata_hash !== undefined && receipt.metadata_hash !== null && receipt.metadata_hash !== "") {
    if (typeof receipt.metadata_hash !== "string" || !SHA256.test(receipt.metadata_hash.trim())) {
      throw new DeliveryReceiptError("receipt.metadata_hash must be sha256:<64 hex>", 400)
    }
    metadataHash = receipt.metadata_hash.trim().toLowerCase()
  }

  const legacy = schemaIsLegacy(schemaVersion)
  if (!legacy && schemaRequiresMetadata(schemaVersion) && !metadataHash) {
    throw new DeliveryReceiptError(`AER-1 v${schemaVersion} requires receipt.metadata_hash`, 400)
  }

  const provenanceClass =
    typeof receipt.provenance_class === "string" && receipt.provenance_class.trim()
      ? receipt.provenance_class.trim()
      : null

  // v0.4+ envelopes bind issuer_claims.provenance_class into canonical_bytes.
  // Require that binding for v0.4+ and make sure it agrees with provenance_class.
  let provenanceBinding = legacy ? "legacy_not_bound" : "not_checked"
  if (!legacy) {
    if (!provenanceClass) {
      throw new DeliveryReceiptError("receipt.provenance_class is required for v0.4+ receipts", 400)
    }
    let envelope: unknown
    try {
      envelope = JSON.parse(bytes.toString("utf8"))
    } catch {
      throw new DeliveryReceiptError(
        "receipt provenance check failed: v0.4+ canonical_bytes must be a JSON envelope with issuer_claims.provenance_class",
        422
      )
    }
    const claims = isRecord(envelope) && isRecord(envelope.issuer_claims) ? envelope.issuer_claims : null
    const claimed = claims && typeof claims.provenance_class === "string" ? claims.provenance_class.trim() : null
    if (!claimed) {
      throw new DeliveryReceiptError(
        "receipt provenance check failed: canonical_bytes must include issuer_claims.provenance_class",
        422
      )
    }
    if (claimed !== provenanceClass) {
      throw new DeliveryReceiptError(
        `receipt provenance check failed: provenance_class is "${provenanceClass}", canonical issuer_claims.provenance_class is "${claimed}"`,
        422
      )
    }
    provenanceBinding = "pass"
  }

  const metadataBinding = metadataHash
    ? "present_not_verified_offline"
    : legacy
      ? "legacy_not_bound"
      : "not_checked"

  return {
    format: "aer1",
    provider: "inline",
    id,
    url: null,
    verifyUrl: null,
    schemaVersion,
    outputHash,
    canonicalByteLength,
    metadataHash,
    provenanceClass,
    tool: parseReceiptTool(receipt),
    issuedAt: isoOrNull(receipt.created_at ?? receipt.timestamp),
    status: typeof receipt.status === "string" ? receipt.status : null,
    canonicalBytes: base64,
    verification: {
      integrity: "verified",
      source: "inline",
      commitmentMatches: true,
      hostedVerificationStatus: null,
      provenanceBinding,
      metadataBinding,
      issuerAuthenticated: false,
      verifiedAt: now().toISOString(),
      note: "AER-1 byte commitment verified: SHA-256 of canonical_bytes matches output_hash. This proves the saved bytes match the commitment; it does not authenticate the issuer, verify metadata_hash offline, or prove the work is correct.",
    },
  }
}

function zamboBaseUrl(options: VerifyOptions): string {
  return (options.baseUrl || process.env.AER1_VERIFY_BASE_URL || "https://zambo.dev").replace(/\/+$/, "")
}

export function parseZamboReceiptRef(input: DeliveryReceiptInput | string): string {
  const value = typeof input === "string" ? input : input.id || input.url || input.verifyUrl || ""
  if (!value) throw new DeliveryReceiptError("deliveryReceipt requires receipt, id or url", 400)

  const trimmed = value.trim()
  if (UUID.test(trimmed)) return trimmed.toLowerCase()

  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    throw new DeliveryReceiptError("deliveryReceipt.url must be a zambo.dev receipt URL", 400)
  }
  if (url.protocol !== "https:" || url.hostname.toLowerCase() !== ZAMBO_HOST) {
    throw new DeliveryReceiptError(
      "hosted receipt verification is currently supported for zambo.dev URLs only; pass the raw AER-1 receipt object for offline verification",
      400
    )
  }
  const candidates = `${url.pathname}${url.search}`
  const match = candidates.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)
  if (!match) throw new DeliveryReceiptError("could not find a receipt UUID in the zambo.dev URL", 400)
  return match[0].toLowerCase()
}

export async function verifyZamboReceiptById(id: string, options: VerifyOptions = {}): Promise<NormalizedDeliveryReceipt> {
  if (!UUID.test(id)) throw new DeliveryReceiptError("receipt id must be a UUID", 400)
  const base = zamboBaseUrl(options)
  const verifyUrl = `${base}/api/v2/receipt/${id.toLowerCase()}/verify`
  const fetchImpl = options.fetchImpl || fetch
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)

  let response: Response
  try {
    response = await fetchImpl(verifyUrl, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
      cache: "no-store",
    })
  } catch (error) {
    throw new DeliveryReceiptError(
      `could not fetch hosted receipt verification: ${error instanceof Error ? error.message : "request failed"}`,
      422
    )
  } finally {
    clearTimeout(timer)
  }

  if (!response.ok) {
    throw new DeliveryReceiptError(`hosted receipt verification returned HTTP ${response.status}`, 422)
  }
  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    throw new DeliveryReceiptError("hosted receipt verification returned invalid JSON", 422)
  }
  if (!isRecord(payload)) throw new DeliveryReceiptError("hosted receipt verification returned an invalid body", 422)

  const returnedId = typeof payload.id === "string" ? payload.id.trim().toLowerCase() : ""
  if (returnedId !== id.toLowerCase()) {
    throw new DeliveryReceiptError("hosted receipt verification returned a different receipt id", 422)
  }

  const checks = isRecord(payload.checks) ? payload.checks : {}
  const commitment = isRecord(checks.commitment_matches) ? checks.commitment_matches : null
  if (!commitment || commitment.passed !== true) {
    throw new DeliveryReceiptError("hosted receipt verification did not pass the SHA-256 commitment check", 422)
  }

  const receipt = isRecord(payload.receipt) ? payload.receipt : {}
  const rawOutputHash =
    typeof commitment.expected_hash === "string"
      ? commitment.expected_hash
      : typeof receipt.output_hash === "string"
        ? receipt.output_hash
        : ""
  if (!SHA256.test(rawOutputHash.trim())) {
    throw new DeliveryReceiptError("hosted receipt verification did not return a valid output_hash", 422)
  }
  const outputHash = rawOutputHash.trim().toLowerCase()

  // Belt and suspenders: when the hosted API includes canonical bytes, recheck them locally.
  if (typeof receipt.canonical_bytes === "string" && receipt.canonical_bytes.length) {
    const { bytes } = decodeCanonicalBytes(receipt.canonical_bytes)
    const computed = sha256Prefixed(createHash("sha256").update(bytes).digest("hex"))
    if (computed !== outputHash) {
      throw new DeliveryReceiptError("hosted receipt canonical bytes do not match its output_hash", 422)
    }
    if (
      receipt.canonical_byte_length !== undefined &&
      receipt.canonical_byte_length !== null &&
      Number(receipt.canonical_byte_length) !== bytes.length
    ) {
      throw new DeliveryReceiptError("hosted receipt canonical_byte_length does not match canonical bytes", 422)
    }
  }

  const metadata = isRecord(checks.metadata_binding) ? checks.metadata_binding : null
  const provenance = isRecord(checks.provenance_binding) ? checks.provenance_binding : null
  const metadataHash =
    typeof receipt.metadata_hash === "string" && SHA256.test(receipt.metadata_hash.trim())
      ? receipt.metadata_hash.trim().toLowerCase()
      : null
  const schemaVersion =
    typeof receipt.receipt_schema_version === "string" && receipt.receipt_schema_version.trim()
      ? receipt.receipt_schema_version.trim()
      : null
  const hostedStatus = typeof payload.verification_status === "string" ? payload.verification_status : null
  const now = options.now || (() => new Date())

  return {
    format: "aer1",
    provider: "zambo",
    id: id.toLowerCase(),
    url: `https://${ZAMBO_HOST}/run/${id.toLowerCase()}`,
    verifyUrl,
    schemaVersion,
    outputHash,
    canonicalByteLength:
      typeof receipt.canonical_byte_length === "number" ? receipt.canonical_byte_length : null,
    metadataHash,
    provenanceClass: typeof receipt.provenance_class === "string" ? receipt.provenance_class : null,
    tool: parseReceiptTool(receipt),
    issuedAt: isoOrNull(receipt.created_at ?? receipt.timestamp),
    status: typeof receipt.status === "string" ? receipt.status : null,
    canonicalBytes: null,
    verification: {
      integrity: "verified",
      source: "zambo_hosted",
      commitmentMatches: true,
      hostedVerificationStatus: hostedStatus,
      provenanceBinding: provenance ? String(provenance.status || "not_checked") : "not_checked",
      metadataBinding: metadata ? String(metadata.status || "not_checked") : "not_checked",
      issuerAuthenticated: false,
      verifiedAt: now().toISOString(),
      note: "Hosted AER-1 verifier reported a passing SHA-256 commitment check. A receipt proves the saved bytes match the commitment; it does not authenticate the issuer, guarantee metadata/provenance binding, or prove the work is correct.",
    },
  }
}

/**
 * Resolve the optional `deliveryReceipt` request field.
 *
 * Accepted shapes:
 *   { format: "aer1", receipt: <raw AER-1 receipt or MCP result with _receipt> }
 *   { format: "aer1", id: "<uuid>" }
 *   { format: "aer1", url: "https://zambo.dev/run/<uuid>" }
 *   "<uuid>" or "https://zambo.dev/run/<uuid>"
 */
export async function verifyDeliveryReceipt(
  input: unknown,
  options: VerifyOptions = {}
): Promise<NormalizedDeliveryReceipt> {
  if (typeof input === "string") {
    const id = parseZamboReceiptRef(input)
    return verifyZamboReceiptById(id, options)
  }
  if (!isRecord(input)) {
    throw new DeliveryReceiptError("deliveryReceipt must be an object or a zambo.dev receipt id/url", 400)
  }
  const format = typeof input.format === "string" ? input.format.toLowerCase() : "aer1"
  if (format !== "aer1") {
    throw new DeliveryReceiptError(`unsupported deliveryReceipt.format "${format}"; supported: aer1`, 400)
  }

  if (input.receipt !== undefined && input.receipt !== null) {
    const verified = verifyAer1ReceiptObject(input.receipt, options.now)
    // If the caller also provided a zambo URL, attach it for the buyer's convenience.
    if (typeof input.url === "string" && input.url.trim()) {
      try {
        const id = parseZamboReceiptRef({ url: input.url })
        if (id === verified.id) verified.url = `https://${ZAMBO_HOST}/run/${id}`
      } catch {
        // ignore a mismatched/non-zambo vanity URL for an inline receipt
      }
    }
    return verified
  }

  const id = parseZamboReceiptRef({
    id: typeof input.id === "string" ? input.id : undefined,
    url: typeof input.url === "string" ? input.url : undefined,
    verifyUrl: typeof input.verifyUrl === "string" ? input.verifyUrl : undefined,
  })
  return verifyZamboReceiptById(id, options)
}
