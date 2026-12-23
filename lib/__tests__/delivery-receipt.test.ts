import { createHash } from "crypto"
import {
  DeliveryReceiptError,
  hashesMatch,
  parseZamboReceiptRef,
  verifyAer1ReceiptObject,
  verifyDeliveryReceipt,
  verifyZamboReceiptById,
} from "@/lib/agent/delivery-receipt"

const ID = "00000000-0000-4000-8000-000000000010"

function sha256Hex(value: Buffer | string): string {
  return createHash("sha256").update(value).digest("hex")
}

function makeReceipt(overrides: Record<string, unknown> = {}) {
  const envelope = {
    issuer_claims: { provenance_class: "EXECUTED BY ZAMBO" },
    output: { message: "AER-1 test output" },
    receipt_schema_version: "0.4",
  }
  const bytes = Buffer.from(JSON.stringify(envelope), "utf8")
  const canonicalBytes = bytes.toString("base64")
  return {
    id: ID,
    receipt_schema_version: "0.4",
    output_hash: `sha256:${sha256Hex(bytes)}`,
    hash_algorithm: "sha256",
    canonical_bytes: canonicalBytes,
    canonical_byte_length: bytes.length,
    metadata_hash: `sha256:${"a".repeat(64)}`,
    provenance_class: "EXECUTED BY ZAMBO",
    tool: { name: "demo_tool", version: "1.0.0", scope: "public" },
    created_at: "2026-12-23T10:00:00.000Z",
    status: "executed",
    ...overrides,
  }
}

describe("delivery receipt verification", () => {
  it("verifies an inline AER-1 v0.4 byte commitment", () => {
    const receipt = makeReceipt()
    const verified = verifyAer1ReceiptObject(receipt, () => new Date("2026-12-24T00:00:00.000Z"))

    expect(verified.format).toBe("aer1")
    expect(verified.provider).toBe("inline")
    expect(verified.id).toBe(ID)
    expect(verified.outputHash).toBe(receipt.output_hash)
    expect(verified.verification.integrity).toBe("verified")
    expect(verified.verification.commitmentMatches).toBe(true)
    expect(verified.verification.provenanceBinding).toBe("pass")
    expect(verified.verification.metadataBinding).toBe("present_not_verified_offline")
    expect(verified.verification.issuerAuthenticated).toBe(false)
    expect(verified.verification.verifiedAt).toBe("2026-12-24T00:00:00.000Z")
    expect(verified.canonicalBytes).toBe(receipt.canonical_bytes)
  })

  it("unwraps a raw MCP result carrying _receipt", () => {
    const receipt = makeReceipt()
    const verified = verifyAer1ReceiptObject({ jsonrpc: "2.0", result: { _receipt: receipt } })
    expect(verified.id).toBe(ID)
  })

  it("rejects tampered canonical bytes", () => {
    const receipt = makeReceipt()
    const bytes = Buffer.from(receipt.canonical_bytes, "base64")
    bytes[0] = bytes[0] ^ 0x01
    const tampered = { ...receipt, canonical_bytes: bytes.toString("base64") }
    expect(() => verifyAer1ReceiptObject(tampered)).toThrow(/integrity check failed/)
  })

  it("rejects a mismatched canonical_byte_length", () => {
    const receipt = makeReceipt({ canonical_byte_length: 1 })
    expect(() => verifyAer1ReceiptObject(receipt)).toThrow(/canonical_byte_length/)
  })

  it("rejects v0.4 receipts without metadata_hash", () => {
    const receipt = makeReceipt({ metadata_hash: undefined })
    expect(() => verifyAer1ReceiptObject(receipt)).toThrow(/requires receipt.metadata_hash/)
  })

  it("rejects a provenance claim that differs from the canonical envelope", () => {
    const receipt = makeReceipt({ provenance_class: "LOGGED BY AGENT" })
    expect(() => verifyAer1ReceiptObject(receipt)).toThrow(/provenance check failed/)
  })

  it("rejects a v0.4 canonical envelope without issuer_claims.provenance_class", () => {
    const bytes = Buffer.from(JSON.stringify({ output: { ok: true }, receipt_schema_version: "0.4" }), "utf8")
    const receipt = makeReceipt({
      canonical_bytes: bytes.toString("base64"),
      canonical_byte_length: bytes.length,
      output_hash: `sha256:${sha256Hex(bytes)}`,
    })
    expect(() => verifyAer1ReceiptObject(receipt)).toThrow(/issuer_claims\.provenance_class/)
  })

  it("accepts legacy v0.3 receipts and marks provenance as legacy", () => {
    const envelope = { output: { ok: true }, receipt_schema_version: "0.3" }
    const bytes = Buffer.from(JSON.stringify(envelope), "utf8")
    const receipt = makeReceipt({
      receipt_schema_version: "0.3",
      metadata_hash: undefined,
      provenance_class: "EXECUTED BY ZAMBO",
      canonical_bytes: bytes.toString("base64"),
      canonical_byte_length: bytes.length,
      output_hash: `sha256:${sha256Hex(bytes)}`,
    })
    const verified = verifyAer1ReceiptObject(receipt)
    expect(verified.verification.integrity).toBe("verified")
    expect(verified.verification.provenanceBinding).toBe("legacy_not_bound")
    expect(verified.verification.metadataBinding).toBe("legacy_not_bound")
  })

  it("compares 0x and sha256 hashes by their hex digest", () => {
    const hex = "a".repeat(64)
    expect(hashesMatch(`0x${hex}`, `sha256:${hex}`)).toBe(true)
    expect(hashesMatch(`0x${hex}`, `sha256:${"b".repeat(64)}`)).toBe(false)
  })

  it("parses UUIDs and zambo.dev URLs and rejects other hosts", () => {
    expect(parseZamboReceiptRef(ID)).toBe(ID)
    expect(parseZamboReceiptRef(`https://zambo.dev/run/${ID}`)).toBe(ID)
    expect(parseZamboReceiptRef(`https://zambo.dev/verify/?id=${ID}`)).toBe(ID)
    expect(parseZamboReceiptRef(`https://zambo.dev/api/v2/receipt/${ID}/verify`)).toBe(ID)
    expect(() => parseZamboReceiptRef(`https://evil.example/run/${ID}`)).toThrow(DeliveryReceiptError)
  })

  it("verifies a hosted zambo.dev receipt through its v2 verify endpoint", async () => {
    const receipt = makeReceipt()
    const payload = {
      api_version: 2,
      id: ID,
      verification_status: "verified",
      receipt,
      checks: {
        commitment_matches: { status: "pass", passed: true, expected_hash: receipt.output_hash },
        metadata_binding: { status: "pass", passed: true },
        provenance_binding: { status: "pass", passed: true },
      },
    }
    const fetchImpl = (async () =>
      new Response(JSON.stringify(payload), { status: 200, headers: { "content-type": "application/json" } })) as unknown as typeof fetch

    const verified = await verifyZamboReceiptById(ID, {
      fetchImpl,
      now: () => new Date("2026-12-24T00:00:00.000Z"),
    })

    expect(verified.provider).toBe("zambo")
    expect(verified.url).toBe(`https://zambo.dev/run/${ID}`)
    expect(verified.verifyUrl).toBe(`https://zambo.dev/api/v2/receipt/${ID}/verify`)
    expect(verified.verification.source).toBe("zambo_hosted")
    expect(verified.verification.hostedVerificationStatus).toBe("verified")
    expect(verified.verification.metadataBinding).toBe("pass")
    expect(verified.verification.provenanceBinding).toBe("pass")
    expect(verified.canonicalBytes).toBeNull()
  })

  it("rejects a hosted receipt whose commitment check fails", async () => {
    const fetchImpl = (async () =>
      new Response(
        JSON.stringify({
          id: ID,
          verification_status: "failed",
          receipt: {},
          checks: { commitment_matches: { status: "fail", passed: false } },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )) as unknown as typeof fetch

    await expect(verifyZamboReceiptById(ID, { fetchImpl })).rejects.toThrow(/commitment check/)
  })

  it("resolves a deliveryReceipt URL into a hosted verification", async () => {
    const receipt = makeReceipt()
    const fetchImpl = (async () =>
      new Response(
        JSON.stringify({
          id: ID,
          verification_status: "verified",
          receipt,
          checks: {
            commitment_matches: { status: "pass", passed: true, expected_hash: receipt.output_hash },
            metadata_binding: { status: "pass", passed: true },
            provenance_binding: { status: "pass", passed: true },
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )) as unknown as typeof fetch

    const verified = await verifyDeliveryReceipt(
      { format: "aer1", url: `https://zambo.dev/run/${ID}` },
      { fetchImpl }
    )
    expect(verified.provider).toBe("zambo")
    expect(verified.outputHash).toBe(receipt.output_hash)
  })
})
