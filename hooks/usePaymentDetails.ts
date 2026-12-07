'use client'
import { useCallback, useState } from 'react'
import { useAccount } from 'wagmi'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { PaymentDetails } from '@/lib/db'

const ERRORS: Record<number, string> = {
  401: 'Tu sesión expiró. Inicia sesión de nuevo.',
  403: 'No tienes acceso a los datos de pago de esta orden',
  404: 'El vendedor aún no ha guardado sus datos de pago',
  502: 'No se pudo consultar la orden en la cadena. Inténtalo de nuevo.',
  503: 'Datos de pago no configurados',
}

class DetailsError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

const isMissing = (e: unknown) => e instanceof DetailsError && e.status === 404

async function getDetails(url: string): Promise<PaymentDetails | null> {
  const res = await fetch(url, { cache: 'no-store', credentials: 'same-origin' })
  if (!res.ok) throw new DetailsError(ERRORS[res.status] ?? 'No se pudieron cargar los datos de pago', res.status)
  const body = (await res.json()) as { details: PaymentDetails | null }
  return body.details
}

/** Datos de pago del maker de la orden (el servidor verifica en cadena que seas parte). */
export function useOrderPaymentDetails(orderId: bigint | undefined, enabled: boolean) {
  const { address } = useAccount()
  const q = useQuery({
    queryKey: ['paymentDetails', 'order', orderId?.toString(), address?.toLowerCase()],
    queryFn: () => getDetails(`/api/payment-details?orderId=${orderId!.toString()}`),
    enabled: enabled && orderId !== undefined,
    retry: false,
    gcTime: 0,
  })
  return {
    data: q.data,
    isLoading: q.isLoading,
    error: q.error ? (q.error as Error).message : undefined,
    /** El servidor respondió 404: el vendedor aún no guardó sus datos de pago. */
    missing: isMissing(q.error),
  }
}

/** Mis propios datos guardados. */
export function useMyPaymentDetails(enabled: boolean) {
  const { address } = useAccount()
  const q = useQuery({
    queryKey: ['paymentDetails', 'mine', address?.toLowerCase()],
    queryFn: () => getDetails('/api/payment-details'),
    enabled,
    retry: false,
    gcTime: 0,
  })
  return { data: q.data, isLoading: q.isLoading, error: q.error ? (q.error as Error).message : undefined }
}

export function useSavePaymentDetails() {
  const queryClient = useQueryClient()
  const [pending, setPending] = useState(false)
  const save = useCallback(
    async (details: PaymentDetails): Promise<{ ok: true } | { ok: false; error: string }> => {
      setPending(true)
      try {
        const res = await fetch('/api/payment-details', {
          method: 'PUT',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(details),
        })
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { error?: string }
          const msg = res.status === 400 && body.error ? body.error : ERRORS[res.status] ?? 'No se pudo guardar'
          return { ok: false, error: msg }
        }
        await queryClient.invalidateQueries({ queryKey: ['paymentDetails'] })
        return { ok: true }
      } catch {
        return { ok: false, error: 'No se pudo guardar' }
      } finally {
        setPending(false)
      }
    },
    [queryClient],
  )
  return { save, pending }
}
