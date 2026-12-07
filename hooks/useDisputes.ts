'use client'
import { useQuery } from '@tanstack/react-query'
import type { Address } from 'viem'
import { isConfigured } from '@/lib/config'
import {
  fetchDispute,
  fetchDisputedOrders,
  fetchIsArbiter,
  fetchVoteStatus,
  type DisputeView,
  type VoteStatus,
} from '@/lib/reads'
import { publicClient } from './publicClient'

export function useDisputedOrders() {
  return useQuery({
    queryKey: ['disputes', 'open'],
    queryFn: () => fetchDisputedOrders(publicClient),
    enabled: isConfigured(),
    refetchInterval: 15_000,
    staleTime: 10_000,
  })
}

export function useIsArbiter(account: Address | undefined) {
  return useQuery({
    queryKey: ['disputes', 'arbiter', account?.toLowerCase()],
    queryFn: () => fetchIsArbiter(publicClient, account!),
    enabled: isConfigured() && Boolean(account),
    staleTime: 60_000,
  })
}

export interface DisputeInfo extends VoteStatus {
  dispute: DisputeView
}

/** Disputa de una orden + si `account` ya votó y si es árbitro. */
export function useDispute(orderId: bigint | undefined, account: Address | undefined) {
  return useQuery({
    queryKey: ['dispute', orderId?.toString(), account?.toLowerCase()],
    queryFn: async (): Promise<DisputeInfo> => {
      const [dispute, status] = await Promise.all([
        fetchDispute(publicClient, orderId!),
        account ? fetchVoteStatus(publicClient, orderId!, account) : Promise.resolve({ hasVoted: false, isArbiter: false }),
      ])
      return { dispute, ...status }
    },
    enabled: isConfigured() && orderId !== undefined,
    refetchInterval: 15_000,
    staleTime: 10_000,
  })
}
