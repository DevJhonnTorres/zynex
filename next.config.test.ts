import { describe, it, expect } from 'vitest'
import config from './next.config'

describe('next.config headers', () => {
  it('aplica las cabeceras de seguridad a todas las rutas, sin una CSP completa', async () => {
    const rules = await config.headers!()
    expect(rules).toHaveLength(1)
    expect(rules[0].source).toBe('/:path*')
    const h = Object.fromEntries(rules[0].headers.map(x => [x.key, x.value]))
    expect(h).toEqual({
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "frame-ancestors 'none'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    })
  })
})
