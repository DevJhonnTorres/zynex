// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { PAYMENT_METHODS } from '@/lib/payment-methods'
import { SESSION_COOKIE, signSession } from '@/lib/session'
import { createMemoryStore, type PaymentStore } from '@/lib/db'

const SECRET = 's'.repeat(40)
const HOST = 'app.example.com'
const BUYER = '0x00000000000000000000000000000000000000b1'
const MAKER = '0x00000000000000000000000000000000000000a1'
const STRANGER = '0x00000000000000000000000000000000000000c9'
const NEQUI = PAYMENT_METHODS[0].id

const chain = {
  order: { id: 7n, adId: 1n, buyer: BUYER, state: 'WAITING_PAYMENT' } as Record<string, unknown>,
  ad: { id: 1n, maker: MAKER } as Record<string, unknown>,
  fail: false,
  configured: true,
}
let store: PaymentStore | null

vi.mock('@/lib/config', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/config')>()),
  isConfigured: () => chain.configured,
}))
vi.mock('@/lib/reads', () => ({
  fetchOrder: vi.fn(async () => {
    if (chain.fail) throw new Error('rpc down')
    return chain.order
  }),
  fetchAd: vi.fn(async () => {
    if (chain.fail) throw new Error('rpc down')
    return chain.ad
  }),
}))
vi.mock('@/hooks/publicClient', () => ({ publicClient: {} }))
vi.mock('@/lib/db', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/db')>()),
  getPaymentStore: () => store,
}))

import { GET, PUT } from './route'
import { fetchOrder } from '@/lib/reads'

function cookie(addr?: string, secret = SECRET): Record<string, string> {
  return addr ? { cookie: `${SESSION_COOKIE}=${signSession(addr as `0x${string}`, secret)}` } : {}
}
function get(query = '', addr?: string) {
  return GET(new NextRequest(`https://${HOST}/api/payment-details${query}`, { headers: { host: HOST, ...cookie(addr) } }))
}
function put(body: unknown, addr?: string, headers: Record<string, string> = {}, raw = false) {
  return PUT(
    new NextRequest(`https://${HOST}/api/payment-details`, {
      method: 'PUT',
      headers: { host: HOST, ...cookie(addr), ...headers },
      body: raw ? (body as string) : JSON.stringify(body),
    }),
  )
}
const DETAILS = { metodo: NEQUI, titular: 'Vendedor Uno', numero: '3001234567' }

beforeEach(async () => {
  process.env.SESSION_SECRET = SECRET
  store = createMemoryStore()
  await store.put(MAKER, DETAILS)
  chain.order = { id: 7n, adId: 1n, buyer: BUYER, state: 'WAITING_PAYMENT' }
  chain.ad = { id: 1n, maker: MAKER }
  chain.fail = false
  chain.configured = true
  vi.mocked(fetchOrder).mockClear()
})
afterEach(() => {
  delete process.env.SESSION_SECRET
})

describe('sesión requerida', () => {
  it('sin sesión -> 401 en GET (propio y por orden) y PUT', async () => {
    expect((await get()).status).toBe(401)
    expect((await get('?orderId=7')).status).toBe(401)
    expect((await put(DETAILS)).status).toBe(401)
  })

  it('cookie con firma de otro secreto -> 401', async () => {
    const r = await GET(
      new NextRequest(`https://${HOST}/api/payment-details`, {
        headers: { host: HOST, ...cookie(MAKER, 'z'.repeat(40)) },
      }),
    )
    expect(r.status).toBe(401)
  })

  it('sin SESSION_SECRET -> 503 en GET y PUT', async () => {
    delete process.env.SESSION_SECRET
    for (const r of [await get(), await get('?orderId=7', BUYER), await put(DETAILS, MAKER)]) {
      expect(r.status).toBe(503)
      expect(await r.json()).toEqual({ error: 'no configurado' })
    }
  })
})

describe('GET propio', () => {
  it('devuelve los datos de la sesión, no-store', async () => {
    const r = await get('', MAKER)
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ details: DETAILS })
    expect(r.headers.get('cache-control')).toBe('no-store')
  })

  it('sin datos guardados -> details null', async () => {
    const r = await get('', BUYER)
    expect(await r.json()).toEqual({ details: null })
  })
})

describe('GET ?orderId=', () => {
  it.each(['WAITING_PAYMENT', 'PAID', 'DISPUTED'])('comprador y maker reciben datos del maker en %s', async state => {
    chain.order = { ...chain.order, state }
    for (const who of [BUYER, MAKER]) {
      const r = await get('?orderId=7', who)
      expect(r.status).toBe(200)
      expect(await r.json()).toEqual({ details: DETAILS })
      expect(r.headers.get('cache-control')).toBe('no-store')
    }
  })

  it('sesión con dirección en otra capitalización funciona (se normaliza)', async () => {
    const r = await get('?orderId=7', BUYER)
    expect(r.status).toBe(200)
  })

  it('ajeno a la orden -> 403 y sin filtrar datos', async () => {
    const r = await get('?orderId=7', STRANGER)
    expect(r.status).toBe(403)
    expect(JSON.stringify(await r.json())).not.toContain('3001234567')
  })

  it.each(['RELEASED', 'CANCELLED', 'EXPIRED', 'RESOLVED'])('estado terminal %s -> 403', async state => {
    chain.order = { ...chain.order, state }
    for (const who of [BUYER, MAKER]) {
      const r = await get('?orderId=7', who)
      expect(r.status).toBe(403)
      expect(JSON.stringify(await r.json())).not.toContain('3001234567')
    }
  })

  it('orden inexistente (NONE) -> 404', async () => {
    chain.order = { ...chain.order, state: 'NONE', buyer: '0x0000000000000000000000000000000000000000' }
    expect((await get('?orderId=7', BUYER)).status).toBe(404)
  })

  it('maker sin datos guardados -> 404', async () => {
    store = createMemoryStore()
    expect((await get('?orderId=7', BUYER)).status).toBe(404)
  })

  it.each(['abc', '-1', '01', '1.5', '', '0x10', ' 7', '1e3', '9'.repeat(80), String(2n ** 256n)])(
    'orderId inválido %j -> 400 sin tocar la cadena',
    async raw => {
      const r = await get(`?orderId=${encodeURIComponent(raw)}`, BUYER)
      expect(r.status).toBe(400)
      expect(fetchOrder).not.toHaveBeenCalled()
    },
  )

  it('el estado viene de la cadena, no del cliente (parámetros extra ignorados)', async () => {
    chain.order = { ...chain.order, state: 'RELEASED' }
    expect((await get('?orderId=7&state=PAID&buyer=' + STRANGER, STRANGER)).status).toBe(403)
  })

  it('fallo del RPC -> 502 sin datos', async () => {
    chain.fail = true
    const r = await get('?orderId=7', BUYER)
    expect(r.status).toBe(502)
  })

  it('sin contrato configurado -> 503', async () => {
    chain.configured = false
    expect((await get('?orderId=7', BUYER)).status).toBe(503)
  })
})

describe('producción sin Supabase (getPaymentStore() === null)', () => {
  beforeEach(() => {
    store = null
  })

  it('GET propio, GET por orden y PUT -> 503 no configurado', async () => {
    for (const r of [await get('', MAKER), await get('?orderId=7', BUYER), await put(DETAILS, MAKER)]) {
      expect(r.status).toBe(503)
      expect(await r.json()).toEqual({ error: 'no configurado' })
    }
  })
})

describe('PUT', () => {
  it('guarda bajo la dirección de la SESIÓN aunque el cuerpo traiga otra', async () => {
    const r = await put({ ...DETAILS, titular: 'Nuevo Titular', address: STRANGER }, BUYER)
    expect(r.status).toBe(200)
    expect((await store!.get(BUYER))?.titular).toBe('Nuevo Titular')
    expect(await store!.get(STRANGER)).toBeNull()
    expect((await store!.get(MAKER))?.titular).toBe('Vendedor Uno')
  })

  it('normaliza y recorta', async () => {
    await put({ metodo: NEQUI.toUpperCase().replace('0X', '0x'), titular: '  Ana  ', numero: ' 3112223344 ' }, BUYER)
    expect(await store!.get(BUYER)).toEqual({ metodo: NEQUI, titular: 'Ana', numero: '3112223344' })
  })

  it.each([
    ['método desconocido', { ...DETAILS, metodo: '0xabc' }],
    ['titular corto', { ...DETAILS, titular: 'A' }],
    ['numero largo', { ...DETAILS, numero: '1'.repeat(41) }],
    ['control chars', { ...DETAILS, titular: 'Ana\u0007Pérez' }],
    ['no objeto', 'hola'],
  ])('validación: %s -> 400', async (_n, body) => {
    const r = await put(body, BUYER)
    expect(r.status).toBe(400)
    expect(await store!.get(BUYER)).toBeNull()
  })

  it('JSON inválido o demasiado grande -> 400', async () => {
    expect((await put('{no', BUYER, {}, true)).status).toBe(400)
    expect((await put(JSON.stringify({ ...DETAILS, relleno: 'x'.repeat(10_000) }), BUYER, {}, true)).status).toBe(400)
  })

  it('Origin ajeno -> 403 (CSRF)', async () => {
    const r = await put(DETAILS, BUYER, { origin: 'https://evil.com' })
    expect(r.status).toBe(403)
    expect(await store!.get(BUYER)).toBeNull()
  })

  it('Origin propio se acepta', async () => {
    expect((await put(DETAILS, BUYER, { origin: `https://${HOST}` })).status).toBe(200)
  })

  it('error del almacén -> 500 genérico, sin datos en la respuesta', async () => {
    store = {
      get: async () => null,
      put: async () => {
        throw new Error('secreto 3001234567')
      },
    }
    const r = await put(DETAILS, BUYER)
    expect(r.status).toBe(500)
    expect(JSON.stringify(await r.json())).not.toContain('3001234567')
  })
})
