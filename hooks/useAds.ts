'use client'
import { useQuery } from '@tanstack/react-query'
import type { Address } from 'viem'
import { isConfigured } from '@/lib/config'
import { fetchAd, fetchAds, fetchAdsByMaker } from '@/lib/reads'
import { publicClient } from './publicClient'

export function useAds() {
  return useQuery({
    queryKey: ['ads'],
    queryFn: () => fetchAds(publicClient),
    enabled: isConfigured(),
    refetchInterval: 15_000,
    staleTime: 10_000,
  })
}

export function useMyAds(account: Address | undefined) {
  return useQuery({
    queryKey: ['myAds', account],
    queryFn: () => fetchAdsByMaker(publicClient, account!),
    enabled: isConfigured() && Boolean(account),
    refetchInterval: 15_000,
    staleTime: 10_000,
  })
}

export function useAd(id: bigint | undefined) {
  return useQuery({
    queryKey: ['ads', 'one', id?.toString()],
    queryFn: () => fetchAd(publicClient, id!),
    enabled: isConfigured() && id !== undefined,
    refetchInterval: 15_000,
    staleTime: 10_000,
  })
}
