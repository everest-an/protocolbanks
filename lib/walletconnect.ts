import { EthereumProvider } from "@walletconnect/ethereum-provider"

type WalletConnectProvider = InstanceType<typeof EthereumProvider>

const PROJECT_ID = process.env.NEXT_PUBLIC_REOWN_PROJECT_ID

const METADATA = {
  name: "Protocol Bank",
  description: "The control plane for agent commerce",
  url: "https://www.protocolbanks.com",
  icons: ["https://www.protocolbanks.com/logo.png"],
}

let provider: WalletConnectProvider | null = null
let address: string | null = null

export function isWalletConnectConfigured(): boolean {
  return Boolean(PROJECT_ID)
}

export async function getWalletConnectProvider(): Promise<WalletConnectProvider> {
  if (!PROJECT_ID) {
    throw new Error(
      "WalletConnect is not configured. Set NEXT_PUBLIC_REOWN_PROJECT_ID to enable it.",
    )
  }

  if (!provider) {
    provider = await EthereumProvider.init({
      projectId: PROJECT_ID,
      chains: [1],
      optionalChains: [137, 42161, 10, 8453, 56, 43114],
      showQrModal: true,
      metadata: METADATA,
    })
    provider.on("accountsChanged", (accounts: string[]) => {
      address = accounts[0] ?? null
    })
    provider.on("disconnect", () => {
      address = null
    })
  }

  return provider
}

export async function connectWalletConnect(): Promise<{
  address: string
  provider: WalletConnectProvider
}> {
  const p = await getWalletConnectProvider()

  if (!p.session) {
    await p.connect()
  } else if (!p.accounts?.length) {
    await p.enable()
  }

  const accounts = p.accounts
  if (!accounts?.length) {
    throw new Error("WalletConnect returned no account.")
  }

  const connectedAddress = accounts[0]
  address = connectedAddress
  return { address: connectedAddress, provider: p }
}

export function getWalletConnectAddress(): string | null {
  return address || provider?.accounts?.[0] || null
}

export async function disconnectWalletConnect(): Promise<void> {
  try {
    if (provider?.session) await provider.disconnect()
  } catch {
    // A stale/expired session must not block the UI disconnect.
  } finally {
    provider = null
    address = null
  }
}
