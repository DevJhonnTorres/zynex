// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { PAYMENT_METHODS } from '@/lib/payment-methods'
import { createMemoryStore, parsePaymentDetails } from '@/lib/db'

const NEQUI = PAYMENT_METHODS[0].id

describe('parsePaymentDetails', () => {
  const ok = { metodo: NEQUI, titular: '  Ana Pérez ', numero: ' 3001234567 ' }

  it('acepta y recorta', () => {
    expect(parsePaymentDetails(ok)).toEqual({
      ok: true,
      value: { metodo: NEQUI, titular: 'Ana Pérez', numero: '3001234567' },
    })
  })

  it('ignora campos extra (p. ej. address)', () => {
    const r = parsePaymentDetails({ ...ok, address: '0xdead' })
    expect(r.ok && Object.keys(r.value).sort()).toEqual(['metodo', 'numero', 'titular'])
  })

  it.each([
    ['no objeto', null],
    ['método desconocido', { ...ok, metodo: '0x1234' }],
    ['método no string', { ...ok, metodo: 5 }],
    ['titular corto', { ...ok, titular: 'A' }],
    ['titular largo', { ...ok, titular: 'A'.repeat(81) }],
    ['numero corto', { ...ok, numero: '123' }],
    ['numero largo', { ...ok, numero: '1'.repeat(41) }],
    ['control en titular', { ...ok, titular: 'Ana\u0000Pérez' }],
    ['salto de línea en número', { ...ok, numero: '3001\n234567' }],
    ['titular no string', { ...ok, titular: 123456 }],
  ])('rechaza %s', (_n, input) => {
    expect(parsePaymentDetails(input).ok).toBe(false)
  })
})

describe('memory store', () => {
  it('get/put por dirección en minúsculas', async () => {
    const s = createMemoryStore()
    expect(await s.get('0x00000000000000000000000000000000000000a1')).toBeNull()
    await s.put('0x00000000000000000000000000000000000000A1', { metodo: NEQUI, titular: 'Ana', numero: '3001234567' })
    expect((await s.get('0x00000000000000000000000000000000000000a1'))?.titular).toBe('Ana')
  })
})
