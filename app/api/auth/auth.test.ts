// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts'
import { createSiweMessage } from 'viem/siwe'
import { GET as nonceGET } from './nonce/route'
import { POST as verifyPOST } from './verify/route'
import { POST as logoutPOST } from './logout/route'
import { GET as meGET } from './me/route'
import { SESSION_COOKIE, signSession } from '@/lib/session'
import { NONCE_COOKIE, createNonceToken } from '@/lib/nonce'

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

async function newNonce(): Promise<{ nonce: string; cookie: string }> {
  const res = await nonceGET(req('/api/auth/nonce'))
  const nonce = (await res.json()).nonce as string
  return { nonce, cookie: res.cookies.get(NONCE_COOKIE)!.value }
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
  const issued = await newNonce()
  const nonce = (over.nonce as string) ?? issued.nonce
  const message = msg({ ...over, nonce }, acc)
  const signature = await signer.signMessage({ message })
  return { message, signature, nonce, cookie: issued.cookie }
}

type VerifyBody = { cookie?: string; [k: string]: unknown }
function verifyReq(body: VerifyBody, headers: Record<string, string> = {}) {
  const { cookie, ...rest } = body
  return req('/api/auth/verify', {
    method: 'POST',
    body: rest,
    headers: { ...(cookie ? { cookie: `${NONCE_COOKIE}=${cookie}` } : {}), ...headers },
  })
}
const verify = (body: VerifyBody, headers?: Record<string, string>) => verifyPOST(verifyReq(body, headers))

beforeEach(() => {
  process.env.SESSION_SECRET = SECRET
  delete process.env.SIWE_DOMAIN
  delete process.env.TRUST_FORWARDED_HOST
})
afterEach(() => {
  delete process.env.SESSION_SECRET
  vi.unstubAllEnvs()
})

describe('GET /api/auth/nonce', () => {
  it('devuelve nonces distintos, sin caché, con cookie firmada httpOnly Strict', async () => {
    const r1 = await nonceGET(req('/api/auth/nonce'))
    const r2 = await nonceGET(req('/api/auth/nonce'))
    const a = (await r1.json()).nonce
    const b = (await r2.json()).nonce
    expect(a).toMatch(/^[a-zA-Z0-9]{16,}$/)
    expect(a).not.toBe(b)
    expect(r1.headers.get('cache-control')).toBe('no-store')
    const c = r1.cookies.get(NONCE_COOKIE)!
    expect(c.value).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/)
    expect(c.httpOnly).toBe(true)
    expect(c.sameSite).toBe('strict')
    expect(c.path).toBe('/')
    expect(c.maxAge).toBe(300)
  })

  it('en producción la cookie es secure', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    process.env.SIWE_DOMAIN = HOST
    const r = await nonceGET(req('/api/auth/nonce'))
    expect(r.cookies.get(NONCE_COOKIE)!.secure).toBe(true)
  })
})

describe('nonce en cookie (sin estado)', () => {
  const cleared = (res: Response & { cookies: any }) => {
    const c = res.cookies.get(NONCE_COOKIE)
    return c && c.value === '' && c.maxAge === 0
  }

  it('sin cookie de nonce -> 401', async () => {
    const body = await login()
    const res = await verify({ message: body.message, signature: body.signature })
    expect(res.status).toBe(401)
    expect(res.cookies.get(SESSION_COOKIE)).toBeUndefined()
  })

  it('payload manipulado -> 401', async () => {
    const body = await login()
    const sig = body.cookie.split('.')[1]
    const evil = Buffer.from(JSON.stringify({ nonce: 'abcdefgh12345678', exp: 9999999999 })).toString('base64url')
    expect((await verify({ ...body, cookie: `${evil}.${sig}` })).status).toBe(401)
  })

  it('firma manipulada -> 401', async () => {
    const body = await login()
    const [p, s] = body.cookie.split('.')
    const flipped = s.slice(0, -1) + (s.endsWith('A') ? 'B' : 'A')
    expect((await verify({ ...body, cookie: `${p}.${flipped}` })).status).toBe(401)
    expect((await verify({ ...body, cookie: `${p}.` })).status).toBe(401)
    expect((await verify({ ...body, cookie: p })).status).toBe(401)
    expect((await verify({ ...body, cookie: `${body.cookie}.x` })).status).toBe(401)
  })

  it('alfabeto no base64url estricto -> 401', async () => {
    const body = await login()
    const [p, s] = body.cookie.split('.')
    expect((await verify({ ...body, cookie: `${p}=.${s}` })).status).toBe(401)
    expect((await verify({ ...body, cookie: `${p}.${s}+` })).status).toBe(401)
  })

  it('cookie expirada -> 401', async () => {
    const issued = await newNonce()
    const old = createNonceToken(issued.nonce, SECRET, Date.now() - 10 * 60_000)
    const message = msg({ nonce: issued.nonce })
    const signature = await account.signMessage({ message })
    expect((await verify({ message, signature, cookie: old })).status).toBe(401)
  })

  it('nonce de la cookie distinto al del mensaje -> 401', async () => {
    const other1 = await newNonce()
    const message = msg({ nonce: 'zzzzzzzz99999999' })
    const signature = await account.signMessage({ message })
    expect((await verify({ message, signature, cookie: other1.cookie })).status).toBe(401)
  })

  it('cookie de otro secreto -> 401', async () => {
    const forged = createNonceToken('abcdefgh12345678', 'y'.repeat(40))
    const message = msg({ nonce: 'abcdefgh12345678' })
    const signature = await account.signMessage({ message })
    expect((await verify({ message, signature, cookie: forged })).status).toBe(401)
  })

  it('un valor de cookie de sesión no sirve como cookie de nonce (separación de dominios)', async () => {
    const session = signSession(account.address, SECRET)
    const message = msg({ nonce: 'abcdefgh12345678' })
    const signature = await account.signMessage({ message })
    expect((await verify({ message, signature, cookie: session })).status).toBe(401)
  })

  it('éxito: borra la cookie de nonce y fija la de sesión', async () => {
    const res = await verify(await login())
    expect(res.status).toBe(200)
    expect(cleared(res)).toBe(true)
    expect(res.cookies.get(SESSION_COOKIE)!.value).toBeTruthy()
  })

  it('fallo: también borra la cookie de nonce y no fija sesión', async () => {
    const res = await verify(await login({}, other))
    expect(res.status).toBe(401)
    expect(cleared(res)).toBe(true)
    expect(res.cookies.get(SESSION_COOKIE)).toBeUndefined()
  })

  it('tras un intento la cookie ya no está en el navegador: repetir sin cookie -> 401', async () => {
    const body = await login()
    expect((await verify(body)).status).toBe(200)
    expect((await verify({ message: body.message, signature: body.signature })).status).toBe(401)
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

  it('firma de otra cuenta -> 401', async () => {
    expect((await verify(await login({}, other))).status).toBe(401)
  })

  it('firma basura -> 401', async () => {
    for (const signature of ['0x1234', 'nope', '0x' + 'ab'.repeat(65), 123, null]) {
      const issued = await newNonce()
      const m = msg({ nonce: issued.nonce })
      expect((await verify({ message: m, signature, cookie: issued.cookie })).status).toBe(401)
    }
  })

  it('mensaje alterado tras firmar -> 401', async () => {
    const body = await login()
    expect((await verify({ ...body, message: body.message.replace('Zynex', 'Evil') })).status).toBe(401)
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
    const body = await login()
    expect((await verify({ ...body, message: body.message + '\nExtra' })).status).toBe(401)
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

describe('SIWE_DOMAIN obligatorio en producción', () => {
  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'production')
  })

  it('producción sin SIWE_DOMAIN -> 503 en todas las rutas de auth', async () => {
    const rs = [
      await nonceGET(req('/api/auth/nonce')),
      await verify({ message: 'x', signature: '0x' }),
      await meGET(req('/api/auth/me')),
      await logoutPOST(req('/api/auth/logout', { method: 'POST' })),
    ]
    for (const r of rs) {
      expect(r.status).toBe(503)
      expect(await r.json()).toEqual({ error: 'no configurado' })
    }
  })

  it('producción con Host fuera de la lista -> 401 (aunque el mensaje use ese Host)', async () => {
    process.env.SIWE_DOMAIN = 'zynex.example, preview.zynex.example'
    // El mensaje y la petición apuntan a app.example.com, que no está en la lista.
    expect((await verify(await login())).status).toBe(401)
  })

  it('producción con dominio en la lista -> 200', async () => {
    process.env.SIWE_DOMAIN = 'zynex.example, preview.zynex.example'
    const body = await login({ domain: 'preview.zynex.example', uri: 'https://preview.zynex.example' })
    expect((await verify(body)).status).toBe(200)
  })

  it('fuera de producción el fallback a Host sigue funcionando', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    expect((await verify(await login())).status).toBe(200)
  })
})
