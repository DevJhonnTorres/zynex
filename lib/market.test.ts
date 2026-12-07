import { describe, it, expect, vi, afterEach } from 'vitest'
import { calcFee, minFill, validateFill, availableActions, orderStateName, formatCop } from './market'

const E6 = 1_000_000n
const MAKER = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
const BUYER = '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
const OTHER = '0xcccccccccccccccccccccccccccccccccccccccc'
const ad = { maker: MAKER }
const order = (state: string, payDeadline = 1000n, confirmDeadline = 2000n) => ({
  buyer: BUYER, state: state as never, payDeadline, confirmDeadline,
})

describe('orderStateName', () => {
  it('maps enum order', () => {
    expect(orderStateName(0)).toBe('NONE')
    expect(orderStateName(1)).toBe('WAITING_PAYMENT')
    expect(orderStateName(7)).toBe('RESOLVED')
  })
  it('throws on unknown', () => expect(() => orderStateName(9)).toThrow())
})

describe('calcFee', () => {
  it('1% fee', () => expect(calcFee(1000n * E6)).toEqual({ fee: 10n * E6, net: 990n * E6 }))
  it('rounds down tiny amounts', () => expect(calcFee(99n).fee).toBe(0n))
})

describe('minFill', () => {
  it('30%', () => expect(minFill(1000n * E6)).toBe(300n * E6))
})

describe('formatCop', () => {
  it('multiplies price by amount with thousands separator', () => {
    // 4000 COP/USDT * 100 USDT = 400000
    expect(formatCop(4000n * E6, 100n * E6, 6)).toBe('400.000')
  })
})

describe('validateFill', () => {
  const base = { remaining: 1000n * E6, minFill: 300n * E6, fills: 0 }
  it('rejects zero', () => expect(validateFill(base, 0n)).toBeTypeOf('string'))
  it('rejects below min when remaining > min', () => expect(validateFill(base, 100n * E6)).toBeTypeOf('string'))
  it('accepts exactly min', () => expect(validateFill(base, 300n * E6)).toBeNull())
  it('accepts below min if equals remaining', () => {
    expect(validateFill({ remaining: 100n * E6, minFill: 300n * E6, fills: 1 }, 100n * E6)).toBeNull()
  })
  it('last fill must take remaining', () => {
    expect(validateFill({ ...base, fills: 2 }, 400n * E6)).toBeTypeOf('string')
    expect(validateFill({ ...base, fills: 2 }, 1000n * E6)).toBeNull()
  })
  it('rejects below min when remaining < minFill and amount < remaining', () => {
    expect(validateFill({ remaining: 100n * E6, minFill: 300n * E6, fills: 0 }, 50n * E6)).toBeTypeOf('string')
    expect(validateFill({ remaining: 100n * E6, minFill: 300n * E6, fills: 1 }, 50n * E6)).toBeTypeOf('string')
  })
  it('rejects above remaining', () => expect(validateFill(base, 1001n * E6)).toBeTypeOf('string'))
})

describe('availableActions', () => {
  it('buyer before pay deadline: markPaid, cancel', () => {
    expect(availableActions(order('WAITING_PAYMENT'), ad, BUYER, 999)).toEqual(['markPaid', 'cancel'])
  })
  it('after pay deadline (vencida cuenta regresiva): expire and no markPaid', () => {
    const a = availableActions(order('WAITING_PAYMENT'), ad, BUYER, 1001)
    expect(a).toContain('expire')
    expect(a).not.toContain('markPaid')
  })
  it('seller in PAID: release, openDispute', () => {
    expect(availableActions(order('PAID'), ad, MAKER, 1500)).toEqual(['release', 'openDispute'])
  })
  it('buyer in PAID before confirmDeadline: none', () => {
    expect(availableActions(order('PAID'), ad, BUYER, 1500)).toEqual([])
  })
  it('buyer in PAID after confirmDeadline: openDispute', () => {
    expect(availableActions(order('PAID'), ad, BUYER, 2001)).toEqual(['openDispute'])
  })
  it('stranger can expire after the deadline, nothing before', () => {
    expect(availableActions(order('WAITING_PAYMENT'), ad, OTHER, 1001)).toEqual(['expire'])
    expect(availableActions(order('WAITING_PAYMENT'), ad, OTHER, 999)).toEqual([])
    expect(availableActions(order('WAITING_PAYMENT'), ad, undefined, 1001)).toEqual([])
  })
  it('no account or stranger: none', () => {
    expect(availableActions(order('PAID'), ad, undefined, 1500)).toEqual([])
    expect(availableActions(order('PAID'), ad, OTHER, 2500)).toEqual([])
  })
  it('address compare is case-insensitive', () => {
    expect(availableActions(order('PAID'), ad, MAKER.toUpperCase().replace('0X', '0x'), 1500)).toContain('release')
  })
  it('disputed: parties vote', () => {
    expect(availableActions(order('DISPUTED'), ad, BUYER, 1)).toEqual(['vote'])
  })
})

describe('config', () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.resetModules() })
  it('is not configured when env is missing and does not throw', async () => {
    vi.stubEnv('NEXT_PUBLIC_MARKET_ADDRESS', '')
    vi.stubEnv('NEXT_PUBLIC_DISPUTE_ADDRESS', '')
    vi.stubEnv('NEXT_PUBLIC_MARKET_DEPLOY_BLOCK', '')
    const c = await import('./config')
    expect(c.isConfigured()).toBe(false)
    expect(c.DEPLOY_BLOCK).toBe(0n)
    expect(c.RPC_URL).toBe('https://sepolia.base.org')
  })
  it('is configured when env is set', async () => {
    vi.stubEnv('NEXT_PUBLIC_MARKET_ADDRESS', '0x1111111111111111111111111111111111111111')
    vi.stubEnv('NEXT_PUBLIC_DISPUTE_ADDRESS', '0x2222222222222222222222222222222222222222')
    vi.stubEnv('NEXT_PUBLIC_MARKET_DEPLOY_BLOCK', '123')
    const c = await import('./config')
    expect(c.isConfigured()).toBe(true)
    expect(c.DEPLOY_BLOCK).toBe(123n)
  })
})
