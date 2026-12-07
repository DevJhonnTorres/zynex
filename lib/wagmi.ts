'use client'
import { getDefaultConfig } from '@rainbow-me/rainbowkit'
import { http } from 'wagmi'
import { CHAIN, RPC_URL } from '@/lib/config'

export const wagmiConfig = getDefaultConfig({
  appName:   'Zynex P2P',
  projectId: 'zynex-p2p-exchange',
  chains:    [CHAIN],
  transports: { [CHAIN.id]: http(RPC_URL) },
  ssr:       true,
})
