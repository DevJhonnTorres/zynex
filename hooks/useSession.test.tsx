import { renderHook, act, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const ME = '0x00000000000000000000000000000000000000b1'
const acc = { address: ME as string | undefined, isConnected: true, chainId: 84532 }
const signMessageAsync = vi.fn()
vi.mock('wagmi', () => ({
  useAccount: () => acc,
  useSignMessage: () => ({ signMessageAsync }),
}))

import { useSession } from './useSession'

const calls: { url: string; init?: RequestInit }[] = []
let meResponse: () => Response
let nonceResponse: () => Response
let verifyResponse: () => Response

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>
}
const j = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status })

beforeEach(() => {
  calls.length = 0
  acc.address = ME
  acc.isConnected = true
  acc.chainId = 84532
  signMessageAsync.mockReset().mockResolvedValue('0xsig')
  meResponse = () => j({ error: 'no autenticado' }, 401)
  nonceResponse = () => j({ nonce: 'abcdefgh12345678' })
  verifyResponse = () => j({ address: ME })
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init })
    if (url === '/api/auth/me') return meResponse()
    if (url === '/api/auth/nonce') return nonceResponse()
    if (url === '/api/auth/verify') return verifyResponse()
    if (url === '/api/auth/logout') return j({ ok: true })
    throw new Error('url inesperada ' + url)
  }))
})
afterEach(() => vi.unstubAllGlobals())

describe('useSession', () => {
  it('401 en /me -> signed-out', async () => {
    const { result } = renderHook(() => useSession(), { wrapper })
    await waitFor(() => expect(result.current.status).toBe('signed-out'))
    expect(result.current.signedIn).toBe(false)
  })

  it('503 en /me -> unconfigured', async () => {
    meResponse = () => j({ error: 'no configurado' }, 503)
    const { result } = renderHook(() => useSession(), { wrapper })
    await waitFor(() => expect(result.current.status).toBe('unconfigured'))
  })

  it('sesión de otra cuenta que la conectada no cuenta como signedIn', async () => {
    meResponse = () => j({ address: '0x00000000000000000000000000000000000000c9' })
    const { result } = renderHook(() => useSession(), { wrapper })
    await waitFor(() => expect(result.current.status).toBe('signed-in'))
    expect(result.current.signedIn).toBe(false)
  })

  it('signIn arma el mensaje SIWE (dominio, chain, nonce), firma y verifica', async () => {
    const { result } = renderHook(() => useSession(), { wrapper })
    await waitFor(() => expect(result.current.status).toBe('signed-out'))
    meResponse = () => j({ address: ME })
    let r: unknown
    await act(async () => {
      r = await result.current.signIn()
    })
    expect(r).toEqual({ ok: true })
    const message = signMessageAsync.mock.calls[0][0].message as string
    expect(message).toContain(`${window.location.host} wants you to sign in with your Ethereum account:`)
    expect(message).toContain(`Chain ID: 84532`)
    expect(message).toContain('Nonce: abcdefgh12345678')
    const v = calls.find(c => c.url === '/api/auth/verify')!
    expect(JSON.parse(v.init!.body as string)).toEqual({ message, signature: '0xsig' })
    await waitFor(() => expect(result.current.signedIn).toBe(true))
  })

  it('nonce 503 -> error de no configurado, sin pedir firma', async () => {
    nonceResponse = () => j({ error: 'no configurado' }, 503)
    const { result } = renderHook(() => useSession(), { wrapper })
    await waitFor(() => expect(result.current.status).toBe('signed-out'))
    let r: any
    await act(async () => {
      r = await result.current.signIn()
    })
    expect(r).toEqual({ ok: false, error: 'Inicio de sesión no configurado' })
    expect(signMessageAsync).not.toHaveBeenCalled()
  })

  it('firma rechazada -> Firma cancelada', async () => {
    signMessageAsync.mockRejectedValue(Object.assign(new Error('User rejected the request.'), { name: 'UserRejectedRequestError' }))
    const { result } = renderHook(() => useSession(), { wrapper })
    await waitFor(() => expect(result.current.status).toBe('signed-out'))
    let r: any
    await act(async () => {
      r = await result.current.signIn()
    })
    expect(r).toEqual({ ok: false, error: 'Firma cancelada' })
  })

  it('verify 401 -> error genérico claro', async () => {
    verifyResponse = () => j({ error: 'firma inválida' }, 401)
    const { result } = renderHook(() => useSession(), { wrapper })
    await waitFor(() => expect(result.current.status).toBe('signed-out'))
    let r: any
    await act(async () => {
      r = await result.current.signIn()
    })
    expect(r.ok).toBe(false)
    expect(r.error).toMatch(/no se pudo verificar/i)
  })

  it('signOut llama a logout', async () => {
    meResponse = () => j({ address: ME })
    const { result } = renderHook(() => useSession(), { wrapper })
    await waitFor(() => expect(result.current.signedIn).toBe(true))
    meResponse = () => j({ error: 'no autenticado' }, 401)
    await act(async () => {
      await result.current.signOut()
    })
    expect(calls.some(c => c.url === '/api/auth/logout' && c.init?.method === 'POST')).toBe(true)
    await waitFor(() => expect(result.current.signedIn).toBe(false))
  })
})
