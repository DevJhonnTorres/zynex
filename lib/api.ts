import 'server-only'
import { NextResponse, type NextRequest } from 'next/server'

/** Toda respuesta de las rutas de auth/pago lleva `no-store`. */
export function json(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

export const notConfigured = () => json({ error: 'no configurado' }, 503)
export const unauthorized = (msg = 'no autenticado') => json({ error: msg }, 401)

/**
 * Dominios (authority) que puede llevar el mensaje SIWE:
 *  1. `SIWE_DOMAIN` (lista separada por comas; añadir las URLs de preview de Vercel).
 *     OBLIGATORIA en producción: sin ella devuelve null y las rutas de auth responden 503,
 *     porque `Host` lo controla el cliente.
 *  2. Fuera de producción (desarrollo local), la cabecera `Host`. `X-Forwarded-Host` solo se usa con
 *     `TRUST_FORWARDED_HOST=true`: confiar en ella por defecto permitiría reenviar una firma
 *     emitida para otro dominio.
 */
export function allowedDomains(req: NextRequest): string[] | null {
  const fixed = process.env.SIWE_DOMAIN?.split(',').map(s => s.trim()).filter(Boolean)
  if (fixed && fixed.length) return fixed
  if (process.env.NODE_ENV === 'production') return null
  if (process.env.TRUST_FORWARDED_HOST === 'true') {
    const xfh = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim()
    if (xfh) return [xfh]
  }
  const host = req.headers.get('host')?.trim() || new URL(req.url).host
  return [host]
}

/** Si el navegador envía `Origin`, su host debe ser uno de los permitidos (defensa CSRF extra a SameSite=lax). */
export function originAllowed(req: NextRequest): boolean {
  const origin = req.headers.get('origin')
  if (!origin) return true
  try {
    return (allowedDomains(req) ?? []).includes(new URL(origin).host)
  } catch {
    return false
  }
}
