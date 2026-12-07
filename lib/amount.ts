import { parseUnits } from 'viem'

export type ParsedAmount = { amount: bigint } | { error: string } | null

/**
 * Convierte texto decimal a unidades enteras (bigint) con `decimals` decimales.
 * Nunca redondea: más decimales de los soportados es un error. `null` = entrada vacía/inválida.
 */
export function parseAmount(raw: string, decimals: number): ParsedAmount {
  const v = raw.trim().replace(',', '.')
  if (!/^\d*\.?\d*$/.test(v) || v === '' || v === '.') return null
  const frac = v.split('.')[1] ?? ''
  if (frac.length > decimals) return { error: `Máximo ${decimals} decimales` }
  try {
    return { amount: parseUnits(v, decimals) }
  } catch {
    return null
  }
}
