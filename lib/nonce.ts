import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'

/**
 * Nonce SIWE SIN ESTADO en servidor: `/nonce` lo entrega en una cookie httpOnly firmada
 * (`zynex_siwe`) y `/verify` exige que el nonce del mensaje coincida con el de la cookie.
 * Funciona entre instancias/cold starts (Vercel) y no hay mapa que agotar.
 *
 * Firma: HMAC-SHA256(SESSION_SECRET, "siwe-nonce|" + payload). El prefijo separa dominios:
 * una cookie de sesión (HMAC sin prefijo) jamás valida como cookie de nonce.
 *
 * LIMITACIÓN RESIDUAL (diferida): el uso único estricto entre instancias no está garantizado.
 * Dentro de los 5 min de vida, quien tenga la cookie de nonce Y una firma válida podría
 * reutilizarlas; `/verify` borra la cookie en el navegador tras cada intento, así que repetir
 * el ataque exige el cookie jar httpOnly de la víctima. Para uso único estricto haría falta
 * un almacén compartido (Redis/DB).
 */
export const NONCE_COOKIE = 'zynex_siwe'
export const NONCE_TTL_SECONDS = 5 * 60
const B64URL_RE = /^[A-Za-z0-9_-]+$/

function mac(payload: string, secret: string): Buffer {
  return createHmac('sha256', secret).update(`siwe-nonce|${payload}`).digest()
}

export function createNonceToken(nonce: string, secret: string, nowMs: number = Date.now()): string {
  const payload = Buffer.from(
    JSON.stringify({ nonce, exp: Math.floor(nowMs / 1000) + NONCE_TTL_SECONDS }),
  ).toString('base64url')
  return `${payload}.${mac(payload, secret).toString('base64url')}`
}

/** Devuelve el nonce o null ante cualquier defecto. Nunca lanza. */
export function readNonceToken(token: string | undefined, secret: string, nowMs: number = Date.now()): string | null {
  try {
    if (!token) return null
    const parts = token.split('.')
    if (parts.length !== 2) return null
    const [payload, sig] = parts
    if (!payload || !sig || !B64URL_RE.test(payload) || !B64URL_RE.test(sig)) return null
    const given = Buffer.from(sig, 'base64url')
    const expected = mac(payload, secret)
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { nonce?: unknown; exp?: unknown }
    if (!data || typeof data.nonce !== 'string' || typeof data.exp !== 'number') return null
    const nowSec = Math.floor(nowMs / 1000)
    if (data.exp <= nowSec || data.exp > nowSec + NONCE_TTL_SECONDS + 60) return null
    return data.nonce
  } catch {
    return null
  }
}

/** Comparación en tiempo constante de dos nonces. */
export function nonceEquals(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

export function nonceCookieOptions(maxAge: number = NONCE_TTL_SECONDS) {
  return {
    httpOnly: true,
    sameSite: 'strict' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge,
  }
}
