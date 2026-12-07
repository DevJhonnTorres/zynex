// @vitest-environment node
import { describe, it, expect, afterEach } from 'vitest'
import { createHmac } from 'node:crypto'
import { getSessionSecret, signSession, readSessionToken, SESSION_TTL_SECONDS } from '@/lib/session'

const SECRET = 'x'.repeat(40)
const ADDR = '0x00000000000000000000000000000000000000a1'
const NOW = 1_800_000_000_000

const b64 = (s: string) => Buffer.from(s).toString('base64url')

describe('session token', () => {
  const original = process.env.SESSION_SECRET
  afterEach(() => {
    if (original === undefined) delete process.env.SESSION_SECRET
    else process.env.SESSION_SECRET = original
  })

  it('getSessionSecret exige >= 32 caracteres', () => {
    delete process.env.SESSION_SECRET
    expect(getSessionSecret()).toBeNull()
    process.env.SESSION_SECRET = 'corto'
    expect(getSessionSecret()).toBeNull()
    process.env.SESSION_SECRET = SECRET
    expect(getSessionSecret()).toBe(SECRET)
  })

  it('ida y vuelta, dirección en minúsculas, 8 h', () => {
    const t = signSession(ADDR.toUpperCase().replace('0X', '0x') as `0x${string}`, SECRET, NOW)
    const s = readSessionToken(t, SECRET, NOW + 1000)
    expect(s).toEqual({ address: ADDR })
    expect(SESSION_TTL_SECONDS).toBe(8 * 3600)
  })

  it('expirado -> null', () => {
    const t = signSession(ADDR, SECRET, NOW)
    expect(readSessionToken(t, SECRET, NOW + SESSION_TTL_SECONDS * 1000 + 1000)).toBeNull()
  })

  it('payload alterado -> null', () => {
    const t = signSession(ADDR, SECRET, NOW)
    const [, sig] = t.split('.')
    const evil = b64(JSON.stringify({ address: '0x00000000000000000000000000000000000000b2', exp: Math.floor(NOW / 1000) + 99999 }))
    expect(readSessionToken(`${evil}.${sig}`, SECRET, NOW)).toBeNull()
  })

  it('firma alterada, vacía o con otro secreto -> null', () => {
    const t = signSession(ADDR, SECRET, NOW)
    const [p, sig] = t.split('.')
    const flipped = sig.slice(0, -1) + (sig.endsWith('A') ? 'B' : 'A')
    expect(readSessionToken(`${p}.${flipped}`, SECRET, NOW)).toBeNull()
    expect(readSessionToken(`${p}.`, SECRET, NOW)).toBeNull()
    expect(readSessionToken(`${p}`, SECRET, NOW)).toBeNull()
    expect(readSessionToken(`${p}.${sig}.extra`, SECRET, NOW)).toBeNull()
    expect(readSessionToken(t, 'y'.repeat(40), NOW)).toBeNull()
    expect(readSessionToken('', SECRET, NOW)).toBeNull()
  })

  it('token firmado válido pero con payload malformado -> null', () => {
    const sign = (p: string) => `${p}.${createHmac('sha256', SECRET).update(p).digest('base64url')}`
    const exp = Math.floor(NOW / 1000) + 100
    expect(readSessionToken(sign(b64('no json')), SECRET, NOW)).toBeNull()
    expect(readSessionToken(sign(b64(JSON.stringify({ address: 'nope', exp }))), SECRET, NOW)).toBeNull()
    expect(readSessionToken(sign(b64(JSON.stringify({ address: ADDR, exp: 'x' }))), SECRET, NOW)).toBeNull()
    // exp absurdamente lejano (más que el TTL) -> rechazado
    expect(readSessionToken(sign(b64(JSON.stringify({ address: ADDR, exp: exp + 10 ** 9 }))), SECRET, NOW)).toBeNull()
    // dirección en mayúsculas no canónica -> rechazada
    expect(readSessionToken(sign(b64(JSON.stringify({ address: ADDR.replace('a1', 'A1'), exp }))), SECRET, NOW)).toBeNull()
  })
})
