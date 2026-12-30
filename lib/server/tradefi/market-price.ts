const SCALE = 1_000_000n
const PRICE_RE = /^\d+(?:\.\d+)?$/

/** Parse a positive decimal price into 1e-6 integer units without floating point. */
export function parseHyperliquidPriceUnits(raw: string): bigint {
  const trimmed = raw.trim()
  if (!PRICE_RE.test(trimmed)) throw new Error("invalid market price")
  const [whole, frac = ""] = trimmed.split(".")
  return BigInt(whole) * SCALE + BigInt((frac + "000000").slice(0, 6))
}
