import { adminWallets, isAdminAddress } from "../security/admin-auth"

const OWNER = "0xbf0d7119f553eb5f85c9806f0849f9c86a9b768c"

describe("admin wallet authorization", () => {
  const originalAdmin = process.env.ADMIN_WALLETS
  const originalExempt = process.env.STRATEGY_FEE_EXEMPT_WALLETS

  afterEach(() => {
    if (originalAdmin === undefined) delete process.env.ADMIN_WALLETS
    else process.env.ADMIN_WALLETS = originalAdmin
    if (originalExempt === undefined) delete process.env.STRATEGY_FEE_EXEMPT_WALLETS
    else process.env.STRATEGY_FEE_EXEMPT_WALLETS = originalExempt
  })

  it("defaults to the owner wallet", () => {
    delete process.env.ADMIN_WALLETS
    delete process.env.STRATEGY_FEE_EXEMPT_WALLETS
    expect(adminWallets()).toEqual([OWNER])
    expect(isAdminAddress(OWNER)).toBe(true)
    expect(isAdminAddress(OWNER.toUpperCase().replace("0X", "0x"))).toBe(true)
  })

  it("rejects missing, empty and non-admin addresses", () => {
    delete process.env.ADMIN_WALLETS
    delete process.env.STRATEGY_FEE_EXEMPT_WALLETS
    expect(isAdminAddress(null)).toBe(false)
    expect(isAdminAddress(undefined)).toBe(false)
    expect(isAdminAddress("")).toBe(false)
    expect(isAdminAddress("0x0000000000000000000000000000000000000001")).toBe(false)
  })

  it("does not grant admin via the fee-exempt customer list", () => {
    delete process.env.ADMIN_WALLETS
    process.env.STRATEGY_FEE_EXEMPT_WALLETS = "0x1111111111111111111111111111111111111111"
    expect(isAdminAddress("0x1111111111111111111111111111111111111111")).toBe(false)
    expect(isAdminAddress(OWNER)).toBe(true)
  })

  it("accepts a configured ADMIN_WALLETS allowlist", () => {
    process.env.ADMIN_WALLETS = " 0xABCDEF0000000000000000000000000000000001, 0xabcdef0000000000000000000000000000000002 "
    expect(adminWallets()).toEqual([
      "0xabcdef0000000000000000000000000000000001",
      "0xabcdef0000000000000000000000000000000002",
    ])
    expect(isAdminAddress("0xabcdef0000000000000000000000000000000002")).toBe(true)
    expect(isAdminAddress(OWNER)).toBe(false)
  })
})
