'use client'
import { useQuery } from '@tanstack/react-query'
import { erc20Abi, type Address } from 'viem'
import { MARKET_ADDRESS } from '@/lib/config'
import { publicClient } from './publicClient'

export interface TokenPosition {
  balance: bigint
  allowance: bigint
}

/**
 * Saldo del token y allowance de `account` hacia el mercado. `undefined` mientras
 * carga. La clave empieza por 'erc20': useMarketWrite la invalida tras cada escritura.
 */
export function useTokenPosition(token: Address | undefined, account: Address | undefined) {
  return useQuery({
    queryKey: ['erc20', 'position', token?.toLowerCase(), account?.toLowerCase()],
    queryFn: async (): Promise<TokenPosition> => {
      const [balance, allowance] = await Promise.all([
        publicClient.readContract({ address: token!, abi: erc20Abi, functionName: 'balanceOf', args: [account!] }),
        publicClient.readContract({ address: token!, abi: erc20Abi, functionName: 'allowance', args: [account!, MARKET_ADDRESS!] }),
      ])
      return { balance, allowance }
    },
    enabled: Boolean(token && account && MARKET_ADDRESS),
    staleTime: 0,
    refetchInterval: 15_000,
  })
}
