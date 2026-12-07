'use client'
import { getDefaultConfig } from '@rainbow-me/rainbowkit'
import { http } from 'wagmi'
import { CHAIN, RPC_URL } from '@/lib/config'

/** Solo desarrollo: NO es un project id real de WalletConnect; las wallets móviles no funcionarán con él. */
export const DEV_PLACEHOLDER_WALLETCONNECT_PROJECT_ID = 'zynex-dev-placeholder-no-walletconnect'

let warned = false

/** `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`, o el placeholder de desarrollo con un único aviso en consola. Nunca lanza. */
export function resolveWalletConnectProjectId(): string {
  const id = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID?.trim()
  if (id) return id
  if (!warned) {
    warned = true
    console.warn(
      '[wagmi] NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID no configurado: se usa un placeholder de desarrollo; ' +
        'WalletConnect y las wallets móviles no funcionarán.',
    )
  }
  return DEV_PLACEHOLDER_WALLETCONNECT_PROJECT_ID
}

export const wagmiConfig = getDefaultConfig({
  appName:   'Zynex P2P',
  projectId: resolveWalletConnectProjectId(),
  chains:    [CHAIN],
  transports: { [CHAIN.id]: http(RPC_URL) },
  ssr:       true,
})
