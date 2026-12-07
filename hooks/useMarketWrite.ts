'use client'
import { useCallback, useState } from 'react'
import { useAccount, useConfig, useWriteContract } from 'wagmi'
import { waitForTransactionReceipt } from 'wagmi/actions'
import { useQueryClient } from '@tanstack/react-query'
import { erc20Abi, type Address, type Hash } from 'viem'
import { MarketP2PAbi } from '@/lib/abi/MarketP2P'
import { CHAIN, MARKET_ADDRESS } from '@/lib/config'

export type WriteResult = { ok: true; hash: Hash } | { ok: false; error: string }

export const WRONG_NETWORK_MESSAGE = 'Cambia a Base Sepolia'

const READ_KEYS = ['ads', 'myAds', 'orders', 'order'] as const

function errorMessage(err: unknown): string {
  const e = err as { name?: string; shortMessage?: string; message?: string; cause?: { name?: string } }
  const text = `${e?.name ?? ''} ${e?.cause?.name ?? ''} ${e?.shortMessage ?? e?.message ?? ''}`
  if (/UserRejected|rejected|denied/i.test(text)) return 'Rechazaste la transacción en tu wallet'
  if (/insufficient funds/i.test(text)) return 'Fondos insuficientes para pagar el gas'
  return 'No se pudo completar la transacción. Inténtalo de nuevo'
}

export function useMarketWrite() {
  const { isConnected, chainId } = useAccount()
  const config = useConfig()
  const queryClient = useQueryClient()
  const { writeContractAsync } = useWriteContract()
  const [pending, setPending] = useState(false)

  const wrongNetwork = isConnected && chainId !== CHAIN.id

  const run = useCallback(
    async (send: () => Promise<Hash>): Promise<WriteResult> => {
      if (!isConnected) return { ok: false, error: 'Conecta tu wallet' }
      if (chainId !== CHAIN.id) return { ok: false, error: WRONG_NETWORK_MESSAGE }
      setPending(true)
      try {
        const hash = await send()
        const receipt = await waitForTransactionReceipt(config, { hash, chainId: CHAIN.id })
        if (receipt.status !== 'success') {
          return { ok: false, error: 'La transacción fue revertida en la red' }
        }
        await Promise.all(READ_KEYS.map(k => queryClient.invalidateQueries({ queryKey: [k] })))
        return { ok: true, hash }
      } catch (err) {
        return { ok: false, error: errorMessage(err) }
      } finally {
        setPending(false)
      }
    },
    [isConnected, chainId, config, queryClient],
  )

  const market = useCallback(
    (functionName: string, args: readonly unknown[]) =>
      run(() =>
        writeContractAsync({
          address: MARKET_ADDRESS!,
          abi: MarketP2PAbi,
          functionName,
          args,
          chainId: CHAIN.id,
        } as never),
      ),
    [run, writeContractAsync],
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
    approve: (token: Address, amount: bigint) =>
      run(() =>
        writeContractAsync({
          address: token,
          abi: erc20Abi,
          functionName: 'approve',
          args: [MARKET_ADDRESS!, amount],
          chainId: CHAIN.id,
        } as never),
      ),
  }
}
