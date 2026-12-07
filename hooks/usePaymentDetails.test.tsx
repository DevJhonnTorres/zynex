import { renderHook, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

vi.mock('wagmi', () => ({ useAccount: () => ({ address: '0x00000000000000000000000000000000000000b1' }) }))

import { useMyPaymentDetails, useOrderPaymentDetails, useSavePaymentDetails } from './usePaymentDetails'

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'no configurado' }), { status: 503 })))
})
afterEach(() => vi.unstubAllGlobals())

describe('usePaymentDetails 503', () => {
  it('lectura: 503 -> "Datos de pago no configurados"', async () => {
    const { result } = renderHook(() => useMyPaymentDetails(true), { wrapper })
    await waitFor(() => expect(result.current.error).toBe('Datos de pago no configurados'))
  })

  it('guardado: 503 -> "Datos de pago no configurados"', async () => {
    const { result } = renderHook(() => useSavePaymentDetails(), { wrapper })
    const r = await result.current.save({ metodo: '0xab', titular: 'Ana', numero: '3001234567' })
    expect(r).toEqual({ ok: false, error: 'Datos de pago no configurados' })
  })

  it('orden: 404 se marca como missing (vendedor sin datos)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'x' }), { status: 404 })))
    const { result } = renderHook(() => useOrderPaymentDetails(7n, true), { wrapper })
    await waitFor(() => expect(result.current.missing).toBe(true))
  })

  it('orden: 403 no es missing', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'x' }), { status: 403 })))
    const { result } = renderHook(() => useOrderPaymentDetails(7n, true), { wrapper })
    await waitFor(() => expect(result.current.error).toBeTruthy())
    expect(result.current.missing).toBe(false)
  })
})
