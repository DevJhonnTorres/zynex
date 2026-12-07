import { describe, it, expect } from 'vitest'
import { parseAmount } from './amount'

describe('parseAmount', () => {
  it('parsea enteros y decimales a bigint', () => {
    expect(parseAmount('500', 6)).toEqual({ amount: 500_000000n })
    expect(parseAmount('0.5', 6)).toEqual({ amount: 500000n })
    expect(parseAmount('1,25', 6)).toEqual({ amount: 1_250000n })
    expect(parseAmount(' 7 ', 0)).toEqual({ amount: 7n })
  })
  it('rechaza más decimales que el token, sin redondear', () => {
    expect(parseAmount('1.0000001', 6)).toEqual({ error: 'Máximo 6 decimales' })
    expect(parseAmount('1.5', 0)).toEqual({ error: 'Máximo 0 decimales' })
  })
  it('devuelve null con entradas vacías o inválidas', () => {
    for (const v of ['', ' ', '.', 'abc', '1e5', '-1', '1.2.3', '0x10']) {
      expect(parseAmount(v, 6)).toBeNull()
    }
  })
})
