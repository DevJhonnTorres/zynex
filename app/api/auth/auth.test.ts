// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts'
import { createSiweMessage } from 'viem/siwe'
import { GET as nonceGET } from './nonce/route'
import { POST as verifyPOST } from './verify/route'
import { POST as logoutPOST } from './logout/route'
import { GET as meGET } from './me/route'
import { SESSION_COOKIE, signSession } from '@/lib/session'
import { resetNonces } from '@/lib/nonce'

const SECRET = 's'.repeat(40)
const HOST = 'app.example.com'
const account = privateKeyToAccount(generatePrivateKey())
const other = privateKeyToAccount(generatePrivateKey())

function req(path: string, init: { method?: string; headers?: Record<string, string>; body?: unknown } = {}) {
  return new NextRequest(`https://${HOST}${path}`, {
    method: init.method ?? 'GET',
    headers: { host: HOST, ...(init.headers ?? {}) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  })
}

async function newNonce(): Promise<string> {
  const res = await nonceGET(req('/api/auth/nonce'))
  return (await res.json()).nonce
}

function msg(over: Record<string, unknown> = {}, acc = account) {
  return createSiweMessage({
    address: acc.address,
    chainId: 84532,
    domain: HOST,
    nonce: 'abcdefgh12345678',
    uri: `https://${HOST}`,
    version: '1',
    statement: 'Inicia sesión en Zynex P2P',
    issuedAt: new Date(),
    expirationTime: new Date(Date.now() + 5 * 60_000),
    ...over,
  } as Parameters<typeof createSiweMessage>[0])
}

async function login(over: Record<string, unknown> = {}, signer = account, acc = account) {
  const nonce = (over.nonce as string) ?? (await newNonce())
  const message = msg({ ...over, nonce }, acc)
  const signature = await signer.signMessage({ message })
  return { message, signature, nonce }
}

const verify = (body: unknown, headers?: Record<string, string>) =>
  verifyPOST(req('/api/auth/verify', { method: 'POST', body, headers }))

beforeEach(() => {
  process.env.SESSION_SECRET = SECRET
  delete process.env.SIWE_DOMAIN
  delete process.env.TRUST_FORWARDED_HOST
  resetNonces()
})
afterEach(() => {
  delete process.env.SESSION_SECRET
})

describe('GET /api/auth/nonce', () => {
  it('devuelve nonces distintos, sin caché', async () => {
    const r1 = await nonceGET(req('/api/auth/nonce'))
    const r2 = await nonceGET(req('/api/auth/nonce'))
    const a = (await r1.json()).nonce
    const b = (await r2.json()).nonce
    expect(a).toMatch(/^[a-zA-Z0-9]{16,}$/)
    expect(a).not.toBe(b)
    expect(r1.headers.get('cache-control')).toBe('no-store')
  })
})

describe('POST /api/auth/verify', () => {
  it('firma válida -> 200 y cookie de sesión httpOnly lax', async () => {
    const res = await verify(await login())
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ address: account.address.toLowerCase() })
    const c = res.cookies.get(SESSION_COOKIE)!
    expect(c.value).toBeTruthy()
    expect(c.httpOnly).toBe(true)
    expect(c.sameSite).toBe('lax')
    expect(c.path).toBe('/')
    expect(c.maxAge).toBe(8 * 3600)
    expect(res.headers.get('cache-control')).toBe('no-store')
  })

  it('cookie emitida sirve en /me', async () => {
    const res = await verify(await login())
    const token = res.cookies.get(SESSION_COOKIE)!.value
    const me = await meGET(req('/api/auth/me', { headers: { cookie: `${SESSION_COOKIE}=${token}` } }))
    expect(me.status).toBe(200)
    expect(await me.json()).toEqual({ address: account.address.toLowerCase() })
  })

  it('el nonce es de un solo uso (replay -> 401)', async () => {
    const body = await login()
    expect((await verify(body)).status).toBe(200)
    const second = await verify(body)
    expect(second.status).toBe(401)
    expect(second.cookies.get(SESSION_COOKIE)).toBeUndefined()
  })

  it('nonce desconocido (nunca emitido) -> 401', async () => {
    expect((await verify(await login({ nonce: 'neveremitted123' }))).status).toBe(401)
  })

  it('nonce expirado -> 401', async () => {
    const body = await login()
    const { expireNonceForTest } = await import('@/lib/nonce')
    expireNonceForTest(body.nonce)
    expect((await verify(body)).status).toBe(401)
  })

  it('firma de otra cuenta -> 401', async () => {
    expect((await verify(await login({}, other))).status).toBe(401)
  })

  it('firma basura -> 401', async () => {
    const { message } = await login()
    for (const signature of ['0x1234', 'nope', '0x' + 'ab'.repeat(65), 123, null]) {
      resetNonces()
      const n = await newNonce()
      const m = msg({ nonce: n })
      void message
      expect((await verify({ message: m, signature })).status).toBe(401)
    }
  })

  it('mensaje alterado tras firmar -> 401', async () => {
    const { message, signature } = await login()
    expect((await verify({ message: message.replace('Zynex', 'Evil'), signature })).status).toBe(401)
  })

  it('dominio distinto -> 401', async () => {
    expect((await verify(await login({ domain: 'evil.com' }))).status).toBe(401)
  })

  it('dominio: x-forwarded-host NO se confía por defecto', async () => {
    const body = await login({ domain: 'evil.com' })
    expect((await verify(body, { 'x-forwarded-host': 'evil.com' })).status).toBe(401)
  })

  it('dominio: x-forwarded-host se acepta solo con TRUST_FORWARDED_HOST=true', async () => {
    process.env.TRUST_FORWARDED_HOST = 'true'
    const body = await login({ domain: 'public.example.org', uri: 'https://public.example.org' })
    const res = await verify(body, { 'x-forwarded-host': 'public.example.org' })
    expect(res.status).toBe(200)
  })

  it('SIWE_DOMAIN fija el dominio esperado', async () => {
    process.env.SIWE_DOMAIN = 'zynex.example'
    expect((await verify(await login())).status).toBe(401)
    expect((await verify(await login({ domain: 'zynex.example', uri: 'https://zynex.example' }))).status).toBe(200)
  })

  it('chainId distinto -> 401', async () => {
    expect((await verify(await login({ chainId: 1 }))).status).toBe(401)
  })

  it('mensaje expirado -> 401', async () => {
    const past = new Date(Date.now() - 60_000)
    expect((await verify(await login({ issuedAt: new Date(Date.now() - 120_000), expirationTime: past }))).status).toBe(401)
  })

  it('notBefore en el futuro -> 401', async () => {
    expect((await verify(await login({ notBefore: new Date(Date.now() + 3_600_000) }))).status).toBe(401)
  })

  it('uri de otro host -> 401', async () => {
    expect((await verify(await login({ uri: 'https://evil.com' }))).status).toBe(401)
  })

  it('mensaje no canónico (texto extra) -> 401', async () => {
    const { message, signature } = await login()
    expect((await verify({ message: message + '\nExtra', signature })).status).toBe(401)
  })

  it('cuerpo inválido -> 400, no 500', async () => {
    const r = await verifyPOST(
      new NextRequest(`https://${HOST}/api/auth/verify`, { method: 'POST', headers: { host: HOST }, body: '{no json' }),
    )
    expect(r.status).toBe(400)
    expect((await verify({ message: 5, signature: 5 })).status).toBe(401)
    expect((await verify({})).status).toBe(401)
  })
})

describe('GET /api/auth/me y POST /api/auth/logout', () => {
  it('sin cookie -> 401', async () => {
    expect((await meGET(req('/api/auth/me'))).status).toBe(401)
  })

  it('cookie manipulada o expirada -> 401', async () => {
    const good = signSession(account.address, SECRET)
    const [p, s] = good.split('.')
    const tampered = `${Buffer.from(JSON.stringify({ address: other.address.toLowerCase(), exp: 9999999999 })).toString('base64url')}.${s}`
    for (const v of [tampered, `${p}.AAAA`, 'basura', signSession(account.address, SECRET, Date.now() - 9 * 3600_000)]) {
      const r = await meGET(req('/api/auth/me', { headers: { cookie: `${SESSION_COOKIE}=${v}` } }))
      expect(r.status).toBe(401)
    }
  })

  it('cookie firmada con otro secreto -> 401', async () => {
    const t = signSession(account.address, 'z'.repeat(40))
    expect((await meGET(req('/api/auth/me', { headers: { cookie: `${SESSION_COOKIE}=${t}` } }))).status).toBe(401)
  })

  it('logout borra la cookie', async () => {
    const r = await logoutPOST(req('/api/auth/logout', { method: 'POST' }))
    expect(r.status).toBe(200)
    const c = r.cookies.get(SESSION_COOKIE)!
    expect(c.value).toBe('')
    expect(c.maxAge).toBe(0)
  })

  it('logout con Origin ajeno -> 403', async () => {
    const r = await logoutPOST(req('/api/auth/logout', { method: 'POST', headers: { origin: 'https://evil.com' } }))
    expect(r.status).toBe(403)
  })
})

describe('sin SESSION_SECRET -> 503 en todas las rutas', () => {
  it.each([['corto'], [undefined]])('secret=%s', async value => {
    if (value === undefined) delete process.env.SESSION_SECRET
    else process.env.SESSION_SECRET = value
    const rs = [
      await nonceGET(req('/api/auth/nonce')),
      await verify({ message: 'x', signature: '0x' }),
      await meGET(req('/api/auth/me')),
      await logoutPOST(req('/api/auth/logout', { method: 'POST' })),
    ]
    for (const r of rs) {
      expect(r.status).toBe(503)
      expect(await r.json()).toEqual({ error: 'no configurado' })
      expect(r.headers.get('cache-control')).toBe('no-store')
    }
  })
})
