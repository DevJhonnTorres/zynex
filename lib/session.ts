import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import type { NextRequest } from 'next/server'
import type { Address } from 'viem'

export const SESSION_COOKIE = 'zynex_session'
export const SESSION_TTL_SECONDS = 8 * 3600
const ADDRESS_RE = /^0x[0-9a-f]{40}$/

/**
 * Secreto de sesión. Sin él (o con menos de 32 caracteres) NO hay sesión posible:
 * las rutas responden 503. No existe secreto de respaldo.
 */
export function getSessionSecret(): string | null {
  const s = process.env.SESSION_SECRET
  return s && s.length >= 32 ? s : null
}

function mac(payload: string, secret: string): Buffer {
  return createHmac('sha256', secret).update(payload).digest()
}

/** Token `base64url(payload).base64url(HMAC-SHA256)` con payload `{address, exp}` (exp en segundos). */
export function signSession(address: Address, secret: string, nowMs: number = Date.now()): string {
  const payload = Buffer.from(
    JSON.stringify({ address: address.toLowerCase(), exp: Math.floor(nowMs / 1000) + SESSION_TTL_SECONDS }),
  ).toString('base64url')
  return `${payload}.${mac(payload, secret).toString('base64url')}`
}

/** Devuelve la sesión o null ante cualquier defecto (firma, forma, expiración). Nunca lanza. */
export function readSessionToken(
  token: string | undefined,
  secret: string,
  nowMs: number = Date.now(),
): { address: Address } | null {
  try {
    if (!token) return null
    const parts = token.split('.')
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null
    const given = Buffer.from(parts[1], 'base64url')
    const expected = mac(parts[0], secret)
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
    const data = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'))
    if (!data || typeof data !== 'object') return null
    const { address, exp } = data as { address?: unknown; exp?: unknown }
    if (typeof address !== 'string' || !ADDRESS_RE.test(address)) return null
    if (typeof exp !== 'number' || !Number.isInteger(exp)) return null
    const nowSec = Math.floor(nowMs / 1000)
    if (exp <= nowSec) return null
    // Un token no puede vivir más que el TTL (defensa en profundidad).
    if (exp > nowSec + SESSION_TTL_SECONDS + 60) return null
    return { address: address as Address }
  } catch {
    return null
  }
}

export function getSession(req: NextRequest, secret: string): { address: Address } | null {
  return readSessionToken(req.cookies.get(SESSION_COOKIE)?.value, secret)
}

export function sessionCookieOptions(maxAge: number = SESSION_TTL_SECONDS) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge,
  }
}
