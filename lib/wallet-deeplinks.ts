import { getMetaMaskDeepLink, isMobileDevice } from "@/lib/web3"

export const MOBILE_WALLET_EVENT = "pb:choose-mobile-wallet"

export type MobileWalletId = "metamask" | "trust" | "tokenpocket"

export interface MobileWalletOption {
  id: MobileWalletId
  name: string
  hint: string
  initials: string
  className: string
}

export const MOBILE_WALLETS: MobileWalletOption[] = [
  {
    id: "metamask",
    name: "MetaMask",
    hint: "Browser, extension and mobile app",
    initials: "MM",
    className: "bg-orange-500/15 text-orange-600 dark:text-orange-400",
  },
  {
    id: "trust",
    name: "Trust Wallet",
    hint: "Mobile wallet with a dapp browser",
    initials: "TW",
    className: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
  },
  {
    id: "tokenpocket",
    name: "TokenPocket",
    hint: "Mobile wallet with a dapp browser",
    initials: "TP",
    className: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
  },
]

/**
 * Ask the root-level MobileWalletDialog to open. Returns false on desktop or
 * when there is no window, so callers can keep the existing install message.
 */
export function requestMobileWallet(): boolean {
  if (typeof window === "undefined" || !isMobileDevice()) return false
  window.dispatchEvent(new Event(MOBILE_WALLET_EVENT))
  return true
}

export function getWalletDeepLink(id: MobileWalletId): string | null {
  if (typeof window === "undefined") return null
  const currentUrl = window.location.href

  switch (id) {
    case "metamask":
      return getMetaMaskDeepLink() || null
    case "trust":
      return `https://link.trustwallet.com/open_url?coin_id=60&url=${encodeURIComponent(currentUrl)}`
    case "tokenpocket": {
      const params = encodeURIComponent(
        JSON.stringify({ url: currentUrl, chain: "ETH", source: "protocolbanks" }),
      )
      return `tpdapp://open?params=${params}`
    }
    default:
      return null
  }
}

export function openWalletDeepLink(id: MobileWalletId): boolean {
  const link = getWalletDeepLink(id)
  if (!link) return false
  try {
    window.location.assign(link)
    return true
  } catch {
    return false
  }
}
