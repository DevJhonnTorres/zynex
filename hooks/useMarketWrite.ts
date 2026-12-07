'use client'
import { useCallback, useRef, useState } from 'react'
import { useAccount, useConfig, useWriteContract } from 'wagmi'
import { simulateContract, waitForTransactionReceipt } from 'wagmi/actions'
import { useQueryClient } from '@tanstack/react-query'
import { erc20Abi, type Abi, type Address, type Hash } from 'viem'
import { MarketP2PAbi } from '@/lib/abi/MarketP2P'
import { DisputeModuleV2Abi } from '@/lib/abi/DisputeModuleV2'
import { CHAIN, DISPUTE_ADDRESS, MARKET_ADDRESS } from '@/lib/config'
import { PENDING_CONFIRMATION, mapWriteError } from '@/lib/write-errors'

export type WriteResult =
  | { ok: true; hash: Hash }
  | { ok: false; error: string; unconfirmed?: boolean; hash?: Hash }

export const WRONG_NETWORK_MESSAGE = 'Cambia a Base Sepolia'

const READ_KEYS = ['ads', 'myAds', 'orders', 'order', 'disputes', 'dispute', 'erc20'] as const

interface WriteParams {
  address: Address
  abi: Abi
  functionName: string
  args: readonly unknown[]
}

export function useMarketWrite() {
  const { address: account, isConnected, chainId } = useAccount()
  const config = useConfig()
  const queryClient = useQueryClient()
  const { writeContractAsync } = useWriteContract()
  const [pending, setPending] = useState(false)
  const inFlight = useRef(false)

  const wrongNetwork = isConnected && chainId !== CHAIN.id

  const invalidate = useCallback(
    () => Promise.all(READ_KEYS.map(k => queryClient.invalidateQueries({ queryKey: [k] }))),
    [queryClient],
  )

  const run = useCallback(
    async (params: WriteParams): Promise<WriteResult> => {
      if (!isConnected) return { ok: false, error: 'Conecta tu wallet' }
      if (chainId !== CHAIN.id) return { ok: false, error: WRONG_NETWORK_MESSAGE }
      if (inFlight.current) return { ok: false, error: 'Ya hay una transacción en curso' }
      inFlight.current = true
      setPending(true)
      let hash: Hash | undefined
      try {
        try {
          const { request } = await simulateContract(config, {
            ...params,
            account,
            chainId: CHAIN.id,
          } as never)
          hash = await writeContractAsync(request as never)
        } catch (err) {
          await invalidate()
          return { ok: false, error: mapWriteError(err) }
        }
        try {
          const receipt = await waitForTransactionReceipt(config, { hash, chainId: CHAIN.id })
          if (receipt.status !== 'success') {
            await invalidate()
            return { ok: false, error: 'La transacción fue revertida en la red', hash }
          }
        } catch {
          await invalidate()
          return { ok: false, error: PENDING_CONFIRMATION, unconfirmed: true, hash }
        }
        await invalidate()
        return { ok: true, hash }
      } finally {
        inFlight.current = false
        setPending(false)
      }
    },
    [isConnected, chainId, account, config, invalidate, writeContractAsync],
  )

  const market = useCallback(
    (functionName: string, args: readonly unknown[]) =>
      run({ address: MARKET_ADDRESS!, abi: MarketP2PAbi as Abi, functionName, args }),
    [run],
  )

  return {
    wrongNetwork,
    pending,
    openOrder: (adId: bigint, amount: bigint) => market('openOrder', [adId, amount]),
    createAd: (
      token: Address,
      total: bigint,
      fiat: `0x${string}`,
      price: bigint,
      paymentMethod: `0x${string}`,
      paymentWindow: number,
    ) => market('createAd', [token, total, fiat, price, paymentMethod, paymentWindow]),
    closeAd: (adId: bigint) => market('closeAd', [adId]),
    markPaid: (orderId: bigint) => market('markPaid', [orderId]),
    release: (orderId: bigint) => market('release', [orderId]),
    cancelOrder: (orderId: bigint) => market('cancelOrder', [orderId]),
    expireOrder: (orderId: bigint) => market('expireOrder', [orderId]),
    openDispute: (orderId: bigint) => market('openDispute', [orderId]),
    vote: (orderId: bigint, winner: Address) =>
      run({ address: DISPUTE_ADDRESS!, abi: DisputeModuleV2Abi as Abi, functionName: 'vote', args: [orderId, winner] }),
    resolveStaleDispute: (orderId: bigint) => market('resolveStaleDispute', [orderId]),
    approve: (token: Address, amount: bigint) =>
      run({ address: token, abi: erc20Abi, functionName: 'approve', args: [MARKET_ADDRESS!, amount] }),
  }
}
