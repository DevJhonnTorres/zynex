// @vitest-environment node
import { describe, it, expect, vi, afterEach } from 'vitest'
import { PAYMENT_METHODS } from '@/lib/payment-methods'
import { createMemoryStore, getPaymentStore, parsePaymentDetails } from '@/lib/db'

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

describe('Unicode invisible y normalización', () => {
  const base = { metodo: NEQUI, titular: 'Ana Pérez', numero: '3001234567' }
  it.each([
    ['U+202E (RLO)', '‮'],
    ['U+200B (zero width space)', '​'],
    ['U+2066 (LRI)', '⁦'],
    ['U+FEFF (BOM)', '﻿'],
    ['U+2060 (word joiner)', '⁠'],
    ['U+E000 (uso privado)', ''],
    ['U+0378 (sin asignar)', '͸'],
  ])('rechaza %s en titular y número', (_n, ch) => {
    expect(parsePaymentDetails({ ...base, titular: `Ana${ch}Pérez` }).ok).toBe(false)
    expect(parsePaymentDetails({ ...base, numero: `3001${ch}234567` }).ok).toBe(false)
  })

  it('acepta nombres con acentos/ñ y teléfonos normales', () => {
    const r = parsePaymentDetails({ ...base, titular: 'José Núñez', numero: '+57 300 123 4567' })
    expect(r).toEqual({ ok: true, value: { metodo: NEQUI, titular: 'José Núñez', numero: '+57 300 123 4567' } })
  })

  it('NFD de entrada se guarda en NFC', () => {
    const nfd = 'José Núñez'
    const r = parsePaymentDetails({ ...base, titular: nfd })
    expect(r.ok && r.value.titular).toBe('José Núñez'.normalize('NFC'))
    expect(r.ok && r.value.titular.length).toBe(10)
  })

  it('la longitud se mide tras NFC', () => {
    // 2 caracteres NFD que componen 1 en NFC -> debajo del mínimo de 2
    expect(parsePaymentDetails({ ...base, titular: 'é' }).ok).toBe(false)
  })
})

describe('getPaymentStore', () => {
  const g = globalThis as unknown as { __zynexPaymentStore?: unknown }
  afterEach(() => {
    vi.unstubAllEnvs()
    delete g.__zynexPaymentStore
  })

  it('producción sin Supabase -> null (nunca memoria)', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('SUPABASE_URL', '')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')
    expect(getPaymentStore()).toBeNull()
    expect(g.__zynexPaymentStore).toBeUndefined()
  })

  it('producción con solo una de las dos variables -> null', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('SUPABASE_URL', 'https://x.supabase.co')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')
    expect(getPaymentStore()).toBeNull()
  })

  it('producción con Supabase -> almacén', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('SUPABASE_URL', 'https://x.supabase.co')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'k')
    expect(getPaymentStore()).not.toBeNull()
  })

  it('fuera de producción sin Supabase -> memoria que funciona', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('SUPABASE_URL', '')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const s = getPaymentStore()
    expect(s).not.toBeNull()
    await s!.put('0x00000000000000000000000000000000000000a1', { metodo: NEQUI, titular: 'Ana', numero: '3001234567' })
    expect((await s!.get('0x00000000000000000000000000000000000000a1'))?.titular).toBe('Ana')
    warn.mockRestore()
  })
})
