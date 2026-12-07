'use client'
import { useQuery } from '@tanstack/react-query'
import { erc20Abi, type Address } from 'viem'
import { publicClient } from './publicClient'

export interface TokenInfo {
  symbol: string
  decimals: number
}

/** Símbolo y decimales de un ERC-20; `undefined` mientras carga. Se cachea para siempre. */
export function useTokenInfo(address: Address | undefined): TokenInfo | undefined {
  const { data } = useQuery({
    queryKey: ['tokenInfo', address?.toLowerCase()],
    queryFn: async (): Promise<TokenInfo> => {
      const [symbol, decimals] = await Promise.all([
        publicClient.readContract({ address: address!, abi: erc20Abi, functionName: 'symbol' }),
        publicClient.readContract({ address: address!, abi: erc20Abi, functionName: 'decimals' }),
      ])
      return { symbol, decimals: Number(decimals) }
    },
    enabled: Boolean(address),
    staleTime: Infinity,
    gcTime: Infinity,
  })
  return data
}
