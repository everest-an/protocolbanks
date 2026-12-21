/**
 * Admin wallet authorization for operator-only API surfaces.
 *
 * Admin wallets come from ADMIN_WALLETS (comma-separated), falling back to
 * STRATEGY_FEE_EXEMPT_WALLETS, then the platform owner wallet. Never trust a
 * client-supplied address; callers must pass the verified address from
 * requireAuth / withAuth.
 */
const DEFAULT_ADMIN_WALLETS = ["0xbf0d7119f553eb5f85c9806f0849f9c86a9b768c"]

export function adminWallets(): string[] {
  const raw = process.env.ADMIN_WALLETS || process.env.STRATEGY_FEE_EXEMPT_WALLETS
  const list = raw && raw.trim() ? raw.split(",") : DEFAULT_ADMIN_WALLETS
  return Array.from(
    new Set(
      list
        .map((wallet) => wallet.trim().toLowerCase())
        .filter((wallet) => wallet.length > 0),
    ),
  )
}

export function isAdminAddress(address: string | null | undefined): boolean {
  if (!address) return false
  return adminWallets().includes(address.toLowerCase())
}
