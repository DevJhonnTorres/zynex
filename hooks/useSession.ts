'use client'
import { useCallback, useState } from 'react'
import { useAccount, useSignMessage } from 'wagmi'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createSiweMessage } from 'viem/siwe'
import { CHAIN } from '@/lib/config'

export type SessionStatus = 'loading' | 'signed-out' | 'signed-in' | 'unconfigured'
export type SignInResult = { ok: true } | { ok: false; error: string }

type SessionData = { state: 'unconfigured' } | { state: 'out' } | { state: 'in'; address: string }

const SESSION_KEY = ['session'] as const
export const SIGN_IN_STATEMENT = 'Inicia sesión en Zynex P2P para ver y guardar tus datos de pago.'
const NOT_CONFIGURED = 'Inicio de sesión no configurado'

async function fetchSession(): Promise<SessionData> {
  const res = await fetch('/api/auth/me', { cache: 'no-store', credentials: 'same-origin' })
  if (res.status === 503) return { state: 'unconfigured' }
  if (!res.ok) return { state: 'out' }
  const body = (await res.json()) as { address?: string }
  return body.address ? { state: 'in', address: body.address.toLowerCase() } : { state: 'out' }
}

function isUserRejection(err: unknown): boolean {
  const e = err as { name?: string; code?: number; message?: string } | null
  return (
    e?.name === 'UserRejectedRequestError' ||
    e?.code === 4001 ||
    /user rejected|user denied/i.test(e?.message ?? '')
  )
}

export function useSession() {
  const { address: account, isConnected, chainId } = useAccount()
  const { signMessageAsync } = useSignMessage()
  const queryClient = useQueryClient()
  const [pending, setPending] = useState(false)

  const query = useQuery({ queryKey: SESSION_KEY, queryFn: fetchSession, retry: false, staleTime: 30_000 })

  const data = query.data
  const status: SessionStatus = query.isLoading
    ? 'loading'
    : data?.state === 'unconfigured'
      ? 'unconfigured'
      : data?.state === 'in'
        ? 'signed-in'
        : 'signed-out'
  const sessionAddress = data?.state === 'in' ? data.address : undefined
  // La sesión solo cuenta si pertenece a la cuenta conectada ahora mismo.
  const signedIn = Boolean(sessionAddress && account && sessionAddress === account.toLowerCase())
  const wrongNetwork = isConnected && chainId !== CHAIN.id

  const refresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: SESSION_KEY })
    await queryClient.invalidateQueries({ queryKey: ['paymentDetails'] })
  }, [queryClient])

  const signIn = useCallback(async (): Promise<SignInResult> => {
    if (!account) return { ok: false, error: 'Conecta tu wallet' }
    setPending(true)
    try {
      const nonceRes = await fetch('/api/auth/nonce', { cache: 'no-store', credentials: 'same-origin' })
      if (nonceRes.status === 503) return { ok: false, error: NOT_CONFIGURED }
      if (!nonceRes.ok) return { ok: false, error: 'No se pudo iniciar sesión. Inténtalo de nuevo.' }
      const { nonce } = (await nonceRes.json()) as { nonce: string }

      const now = new Date()
      const message = createSiweMessage({
        address: account,
        chainId: CHAIN.id,
        domain: window.location.host,
        nonce,
        uri: window.location.origin,
        version: '1',
        statement: SIGN_IN_STATEMENT,
        issuedAt: now,
        expirationTime: new Date(now.getTime() + 5 * 60_000),
      })
      let signature: string
      try {
        signature = await signMessageAsync({ message })
      } catch (err) {
        return { ok: false, error: isUserRejection(err) ? 'Firma cancelada' : 'No se pudo firmar el mensaje' }
      }

      const res = await fetch('/api/auth/verify', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, signature }),
      })
      if (res.status === 503) return { ok: false, error: NOT_CONFIGURED }
      if (!res.ok) return { ok: false, error: 'No se pudo verificar la firma. Inténtalo de nuevo.' }
      await refresh()
      return { ok: true }
    } catch {
      return { ok: false, error: 'No se pudo iniciar sesión. Inténtalo de nuevo.' }
    } finally {
      setPending(false)
    }
  }, [account, signMessageAsync, refresh])

  const signOut = useCallback(async () => {
    setPending(true)
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' })
    } finally {
      setPending(false)
      await refresh()
    }
  }, [refresh])

  return { status, signedIn, sessionAddress, account, isConnected, wrongNetwork, pending, signIn, signOut }
}
