'use client'
import { useQuery } from '@tanstack/react-query'
import { isConfigured } from '@/lib/config'
import { fetchAllowedTokens } from '@/lib/reads'
import { publicClient } from './publicClient'

export function useAllowedTokens() {
  return useQuery({
    queryKey: ['allowedTokens'],
    queryFn: () => fetchAllowedTokens(publicClient),
    enabled: isConfigured(),
    staleTime: 10_000,
  })
}
