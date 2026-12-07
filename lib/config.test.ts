import { describe, it, expect, vi, afterEach } from 'vitest'

const MARKET = '0x1111111111111111111111111111111111111111'
const DISPUTE = '0x2222222222222222222222222222222222222222'

async function load(env: Record<string, string | undefined>) {
  vi.resetModules()
  for (const [k, v] of Object.entries(env)) {
    if (v === undefined) vi.stubEnv(k, '')
    else vi.stubEnv(k, v)
  }
  return import('./config')
}

afterEach(() => vi.unstubAllEnvs())

describe('isConfigured', () => {
  it('no está configurada si solo falta el bloque de despliegue', async () => {
    const c = await load({
      NEXT_PUBLIC_MARKET_ADDRESS: MARKET,
      NEXT_PUBLIC_DISPUTE_ADDRESS: DISPUTE,
      NEXT_PUBLIC_MARKET_DEPLOY_BLOCK: undefined,
    })
    expect(c.DEPLOY_BLOCK).toBe(0n)
    expect(c.isConfigured()).toBe(false)
  })

  it('no está configurada con bloque inválido o 0', async () => {
    for (const b of ['abc', '0']) {
      const c = await load({
        NEXT_PUBLIC_MARKET_ADDRESS: MARKET,
        NEXT_PUBLIC_DISPUTE_ADDRESS: DISPUTE,
        NEXT_PUBLIC_MARKET_DEPLOY_BLOCK: b,
      })
      expect(c.isConfigured()).toBe(false)
    }
  })

  it('está configurada con direcciones y bloque válidos', async () => {
    const c = await load({
      NEXT_PUBLIC_MARKET_ADDRESS: MARKET,
      NEXT_PUBLIC_DISPUTE_ADDRESS: DISPUTE,
      NEXT_PUBLIC_MARKET_DEPLOY_BLOCK: '12345',
    })
    expect(c.DEPLOY_BLOCK).toBe(12345n)
    expect(c.isConfigured()).toBe(true)
  })

  it('no está configurada si falta una dirección', async () => {
    const c = await load({
      NEXT_PUBLIC_MARKET_ADDRESS: MARKET,
      NEXT_PUBLIC_DISPUTE_ADDRESS: undefined,
      NEXT_PUBLIC_MARKET_DEPLOY_BLOCK: '12345',
    })
    expect(c.isConfigured()).toBe(false)
  })
})

describe('sin configurar no hay llamadas RPC', () => {
  it('fetchAds no consulta el cliente cuando solo falta el bloque', async () => {
    const reads = await (async () => {
      vi.resetModules()
      vi.stubEnv('NEXT_PUBLIC_MARKET_ADDRESS', MARKET)
      vi.stubEnv('NEXT_PUBLIC_DISPUTE_ADDRESS', DISPUTE)
      vi.stubEnv('NEXT_PUBLIC_MARKET_DEPLOY_BLOCK', '')
      return import('./reads')
    })()
    const client = {
      getBlockNumber: vi.fn(),
      getLogs: vi.fn(),
      readContract: vi.fn(),
    }
    expect(await reads.fetchAds(client)).toEqual([])
    expect(await reads.fetchDisputedOrders(client)).toEqual([])
    expect(client.getBlockNumber).not.toHaveBeenCalled()
    expect(client.getLogs).not.toHaveBeenCalled()
    expect(client.readContract).not.toHaveBeenCalled()
  })
})
