import type { NextRequest } from 'next/server'
import { generateSiweNonce } from 'viem/siwe'
import { allowedDomains, json, notConfigured } from '@/lib/api'
import { NONCE_COOKIE, createNonceToken, nonceCookieOptions } from '@/lib/nonce'
import { getSessionSecret } from '@/lib/session'

export const dynamic = 'force-dynamic'

/** Entrega un nonce aleatorio y lo ata a una cookie httpOnly firmada (ver lib/nonce.ts). */
export async function GET(req: NextRequest) {
  const secret = getSessionSecret()
  if (!secret || !allowedDomains(req)) return notConfigured()
  const nonce = generateSiweNonce()
  const res = json({ nonce })
  res.cookies.set(NONCE_COOKIE, createNonceToken(nonce, secret), nonceCookieOptions())
  return res
}
