import { baseSepolia } from 'wagmi/chains'
import type { Address } from 'viem'

export const CHAIN = baseSepolia

export const RPC_URL: string =
  process.env.NEXT_PUBLIC_BASE_SEPOLIA_RPC || 'https://sepolia.base.org'

function addr(v: string | undefined): Address | undefined {
  return v && /^0x[0-9a-fA-F]{40}$/.test(v) ? (v as Address) : undefined
}

function block(v: string | undefined): bigint {
  try {
    return v ? BigInt(v) : 0n
  } catch {
    return 0n
  }
}

export const MARKET_ADDRESS = addr(process.env.NEXT_PUBLIC_MARKET_ADDRESS)
export const DISPUTE_ADDRESS = addr(process.env.NEXT_PUBLIC_DISPUTE_ADDRESS)
export const DEPLOY_BLOCK: bigint = block(process.env.NEXT_PUBLIC_MARKET_DEPLOY_BLOCK)

/**
 * Configurada solo con las dos direcciones Y el bloque de despliegue (> 0): sin él los hooks
 * escanearían logs desde el bloque 0 (miles de getLogs cada 15 s).
 */
export function isConfigured(): boolean {
  return Boolean(MARKET_ADDRESS && DISPUTE_ADDRESS && DEPLOY_BLOCK > 0n)
}
