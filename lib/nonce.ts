import { generateSiweNonce } from 'viem/siwe'

/**
 * Almacén de nonces SIWE EN MEMORIA: de un solo uso, TTL de 5 minutos.
 * Solo es válido con UNA instancia del servidor (o afinidad de sesión): con varias
 * instancias/serverless, el nonce emitido por una no existe en las otras y el login
 * falla cerrado (401). Para multi-instancia, mover a un almacén compartido (Redis/DB).
 */
export const NONCE_TTL_MS = 5 * 60_000
const MAX_NONCES = 10_000

const g = globalThis as unknown as { __zynexNonces?: Map<string, number> }
const nonces: Map<string, number> = (g.__zynexNonces ??= new Map())

function prune(now: number) {
  for (const [n, exp] of nonces) if (exp <= now) nonces.delete(n)
  // Tope duro contra agotamiento de memoria: expulsa los más antiguos (orden de inserción).
  while (nonces.size >= MAX_NONCES) {
    const oldest = nonces.keys().next().value
    if (oldest === undefined) break
    nonces.delete(oldest)
  }
}

export function issueNonce(now: number = Date.now()): string {
  if (nonces.size >= MAX_NONCES) prune(now)
  const nonce = generateSiweNonce()
  nonces.set(nonce, now + NONCE_TTL_MS)
  return nonce
}

/** Consume el nonce (síncrono y atómico): true solo la primera vez y si no expiró. */
export function consumeNonce(nonce: string, now: number = Date.now()): boolean {
  const exp = nonces.get(nonce)
  if (exp === undefined) return false
  nonces.delete(nonce)
  return exp > now
}

export function resetNonces() {
  nonces.clear()
}

export function expireNonceForTest(nonce: string) {
  if (nonces.has(nonce)) nonces.set(nonce, 0)
}
