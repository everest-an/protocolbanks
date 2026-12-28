"use client"

import { useState } from "react"
import Link from "next/link"
import { Check, GitFork, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { useUnifiedWallet } from "@/hooks/use-unified-wallet"
import { createAuthenticatedFetch } from "@/lib/authenticated-fetch"
import { ensureSiweToken } from "@/lib/auth/siwe-client"

/**
 * Fork a public strategy definition into the connected wallet's workspace.
 * The fork is a private definition only — it does not deploy or place orders.
 */
export function ForkStrategyButton({
  definitionId,
  name,
}: {
  definitionId: string
  name: string
}) {
  const { address, connectWallet, isConnecting, signMessage } = useUnifiedWallet()
  const [busy, setBusy] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [forked, setForked] = useState<{ slug: string; name: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const connect = async () => {
    setError(null)
    setConnecting(true)
    try {
      await connectWallet()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not connect wallet")
    } finally {
      setConnecting(false)
    }
  }

  const fork = async () => {
    if (!address) return
    if (!signMessage) {
      setError("This wallet cannot sign the free SIWE message. Try another wallet.")
      return
    }
    setBusy(true)
    setError(null)
    try {
      await ensureSiweToken(address, signMessage)
      const authFetch = createAuthenticatedFetch(address)
      const response = await authFetch(
        `/api/strategies/definitions/${encodeURIComponent(definitionId)}/fork`,
        { method: "POST" },
      )
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body?.error || `HTTP ${response.status}`)
      const fork = body.fork as { slug: string; name: string }
      setForked(fork)
      toast.success(`Forked "${name}" into your workspace as a private copy.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not fork strategy")
    } finally {
      setBusy(false)
    }
  }

  if (forked) {
    return (
      <div className="rounded-lg border border-[#2E7D32]/30 bg-[#2E7D32]/5 px-4 py-3 text-sm">
        <p className="flex items-center gap-2 font-medium text-[#2E7D32]">
          <Check className="h-4 w-4" />
          Private fork created: {forked.name}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-[#6F6B64]">
          It is private and not deployed. Publish it or keep it in your workspace from{" "}
          <Link href="/strategies" className="underline underline-offset-4 hover:text-[#111111]">
            Strategy Lab
          </Link>
          .
        </p>
      </div>
    )
  }

  if (!address) {
    return (
      <div>
        <button
          type="button"
          onClick={() => void connect()}
          disabled={connecting || isConnecting}
          className="inline-flex items-center gap-2 rounded-md border border-[#E4E2DD] bg-white px-4 py-2.5 text-sm font-medium transition hover:bg-[#F7F6F3] disabled:opacity-60"
        >
          {connecting || isConnecting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <GitFork className="h-4 w-4" />
          )}
          Connect wallet to fork
        </button>
        {error ? <p className="mt-2 text-xs text-[#B42318]">{error}</p> : null}
      </div>
    )
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => void fork()}
        disabled={busy}
        className="inline-flex items-center gap-2 rounded-md border border-[#E4E2DD] bg-white px-4 py-2.5 text-sm font-medium transition hover:bg-[#F7F6F3] disabled:opacity-60"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <GitFork className="h-4 w-4" />}
        Fork strategy
      </button>
      {error ? <p className="mt-2 max-w-[34ch] text-xs text-[#B42318]">{error}</p> : null}
    </div>
  )
}
