'use client'
import { useQuery } from '@tanstack/react-query'
import type { Address } from 'viem'
import { isConfigured } from '@/lib/config'
import { fetchOrder, fetchOrdersFor } from '@/lib/reads'
import { publicClient } from './publicClient'

export function useOrders(account: Address | undefined) {
  return useQuery({
    queryKey: ['orders', account],
    queryFn: () => fetchOrdersFor(publicClient, account!),
    enabled: isConfigured() && Boolean(account),
    refetchInterval: 15_000,
    staleTime: 10_000,
  })
}

export function useOrder(id: bigint | undefined) {
  return useQuery({
    queryKey: ['order', id?.toString()],
    queryFn: () => fetchOrder(publicClient, id!),
    enabled: isConfigured() && id !== undefined,
    refetchInterval: 15_000,
    staleTime: 10_000,
  })
}
