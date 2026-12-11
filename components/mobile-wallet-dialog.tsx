"use client"

import { useEffect, useState } from "react"
import { ExternalLink, Wallet } from "lucide-react"
import { toast } from "sonner"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  MOBILE_WALLET_EVENT,
  MOBILE_WALLETS,
  openWalletDeepLink,
  type MobileWalletId,
} from "@/lib/wallet-deeplinks"

/**
 * Shown when a mobile browser without an injected provider taps Connect.
 * Each option opens this dapp inside the wallet's in-app browser, where
 * window.ethereum / window.tronWeb is injected and the normal flow runs.
 */
export function MobileWalletDialog() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const handleOpen = () => setOpen(true)
    window.addEventListener(MOBILE_WALLET_EVENT, handleOpen)
    return () => window.removeEventListener(MOBILE_WALLET_EVENT, handleOpen)
  }, [])

  const choose = (id: MobileWalletId) => {
    if (!openWalletDeepLink(id)) {
      toast.error("Could not open the wallet. Open this page inside the wallet's browser instead.")
    }
    setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wallet className="h-5 w-5" />
            Open in your wallet
          </DialogTitle>
          <DialogDescription>
            Choose a wallet app. We will open Protocol Bank inside its browser so it can connect
            to your account.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-2">
          {MOBILE_WALLETS.map((wallet) => (
            <button
              key={wallet.id}
              type="button"
              onClick={() => choose(wallet.id)}
              className="flex w-full items-center gap-3 rounded-xl border border-border bg-card p-3 text-left transition-colors hover:border-primary/50 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold ${wallet.className}`}
              >
                {wallet.initials}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{wallet.name}</span>
                <span className="block text-xs text-muted-foreground">{wallet.hint}</span>
              </span>
              <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground" />
            </button>
          ))}
        </div>

        <p className="text-xs text-muted-foreground">
          If the app is not installed, the link opens its download page. On desktop, use the
          browser extension instead.
        </p>
      </DialogContent>
    </Dialog>
  )
}
