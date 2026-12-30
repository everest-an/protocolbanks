import { resolveTradefiDatabaseUrl } from "@/lib/server/tradefi/db"
import { parseHyperliquidPriceUnits } from "@/lib/server/tradefi/market-price"

describe("tradeFi runtime configuration", () => {
  it("prefers dedicated direct URLs and skips Prisma Accelerate URLs", () => {
    expect(
      resolveTradefiDatabaseUrl({
        TRADEFI_DATABASE_URL: "postgres://runtime:pass@db.example/app",
        DIRECT_DATABASE_URL: "postgres://migration:pass@db.example/app",
        DATABASE_URL: "prisma+postgres://accelerate.example/?api_key=x",
      }),
    ).toBe("postgres://runtime:pass@db.example/app")
    expect(
      resolveTradefiDatabaseUrl({
        DIRECT_DATABASE_URL: "postgres://migration:pass@db.example/app",
        DATABASE_URL: "prisma+postgres://accelerate.example/?api_key=x",
      }),
    ).toBe("postgres://migration:pass@db.example/app")
    expect(
      resolveTradefiDatabaseUrl({ DATABASE_URL: "postgresql://local:pass@localhost:5432/app" }),
    ).toBe("postgresql://local:pass@localhost:5432/app")
  })

  it("fails closed instead of handing an Accelerate URL to node-postgres", () => {
    expect(() =>
      resolveTradefiDatabaseUrl({
        DATABASE_URL: "prisma+postgres://accelerate.example/?api_key=x",
      }),
    ).toThrow("DATABASE_UNAVAILABLE")
    expect(() => resolveTradefiDatabaseUrl({})).toThrow("DATABASE_UNAVAILABLE")
  })
})

describe("tradeFi market tick price parsing", () => {
  it("parses decimal prices into 1e-6 units without floating point", () => {
    expect(parseHyperliquidPriceUnits("100000.5")).toBe(100000500000n)
    expect(parseHyperliquidPriceUnits("0.123456789")).toBe(123456n)
    expect(parseHyperliquidPriceUnits(" 91234.12 ")).toBe(91234120000n)
  })

  it("rejects malformed or negative prices", () => {
    for (const bad of ["", "-1", "abc", "1e5", "1.2.3"]) {
      expect(() => parseHyperliquidPriceUnits(bad)).toThrow("invalid market price")
    }
  })
})
