import type { NextRequest } from 'next/server'
import { isAddress, verifyMessage } from 'viem'
import { createSiweMessage, parseSiweMessage, validateSiweMessage } from 'viem/siwe'
import { allowedDomains, json, notConfigured, unauthorized } from '@/lib/api'
import { CHAIN } from '@/lib/config'
import { consumeNonce } from '@/lib/nonce'
import { SESSION_COOKIE, getSessionSecret, sessionCookieOptions, signSession } from '@/lib/session'

export const dynamic = 'force-dynamic'

const MAX_MESSAGE = 2000
// Firma ECDSA de EOA: 65 bytes (r,s,v) o 64 bytes compactos (EIP-2098).
const SIGNATURE_RE = /^0x(?:[0-9a-fA-F]{130}|[0-9a-fA-F]{128})$/
const fail = () => unauthorized('firma inválida')

/**
 * POST { message, signature }. Valida el mensaje EIP-4361 y la firma de una EOA.
 * Cualquier defecto -> 401 (nunca 500). Las wallets de contrato (ERC-1271) no se admiten.
 */
export async function POST(req: NextRequest) {
  const secret = getSessionSecret()
  if (!secret) return notConfigured()

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return json({ error: 'solicitud inválida' }, 400)
  }
  const { message, signature } = (body && typeof body === 'object' ? body : {}) as {
    message?: unknown
    signature?: unknown
  }
  if (typeof message !== 'string' || message.length === 0 || message.length > MAX_MESSAGE) return fail()
  if (typeof signature !== 'string' || !SIGNATURE_RE.test(signature)) return fail()

  try {
    const parsed = parseSiweMessage(message)
    const { address, chainId, nonce, domain, uri, issuedAt } = parsed
    if (!address || !isAddress(address, { strict: false }) || !nonce || !domain || !uri || !issuedAt) return fail()
    if (parsed.version !== '1' || chainId !== CHAIN.id) return fail()
    if (Number.isNaN(issuedAt.getTime())) return fail()

    // Canónico: lo que se firmó es exactamente lo que se parseó (sin líneas/campos de contrabando).
    if (createSiweMessage(parsed as Parameters<typeof createSiweMessage>[0]) !== message) return fail()

    const domains = allowedDomains(req)
    if (!domains.includes(domain)) return fail()
    if (new URL(uri).host !== domain) return fail()
    // Comprueba dominio, expirationTime y notBefore (vencido -> false).
    if (!validateSiweMessage({ message: parsed, domain, time: new Date() })) return fail()
    // Un mensaje sin caducidad explícita vale lo que el nonce (5 min); con ella, la que fije.

    // Consumir el nonce ANTES de la verificación asíncrona: dos peticiones concurrentes
    // con el mismo mensaje no pueden ganar ambas. Si la firma falla, el nonce queda quemado.
    if (!consumeNonce(nonce)) return fail()

    const ok = await verifyMessage({ address, message, signature: signature as `0x${string}` })
    if (!ok) return fail()

    const res = json({ address: address.toLowerCase() })
    res.cookies.set(SESSION_COOKIE, signSession(address, secret), sessionCookieOptions())
    return res
  } catch {
    return fail()
  }
}
