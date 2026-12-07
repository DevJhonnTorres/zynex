import { describe, it, expect, vi, beforeEach } from 'vitest'

const MARKET = '0x1111111111111111111111111111111111111111'
const DISPUTE = '0x2222222222222222222222222222222222222222'
const ME = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
const OTHER = '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'

type Cfg = { configured: boolean }
const cfg: Cfg = { configured: true }
vi.mock('@/lib/config', () => ({
  get MARKET_ADDRESS() { return cfg.configured ? MARKET : undefined },
  get DISPUTE_ADDRESS() { return cfg.configured ? DISPUTE : undefined },
  DEPLOY_BLOCK: 100n,
  isConfigured: () => cfg.configured,
}))

import { fetchAds, fetchOrdersFor, fetchOrder, fetchAllowedTokens, fetchDisputedOrders, fetchDispute, fetchVoteStatus } from './reads'

function adStruct(over: Record<string, unknown> = {}) {
  return {
    maker: OTHER, token: '0x3333333333333333333333333333333333333333', active: true,
    fiat: '0x434f50', paymentWindow: 900, fills: 0, paymentMethod: '0x00',
    total: 100n, minFill: 30n, remaining: 100n, price: 4000n * 1_000_000n, ...over,
  }
}
function orderStruct(over: Record<string, unknown> = {}) {
  return {
    adId: 1n, buyer: ME, amount: 50n, state: 1, payDeadline: 10n, confirmDeadline: 0n,
    disputeStart: 0n, ...over,
  }
}

interface FakeOpts {
  latest: bigint
  adLogs?: { adId: bigint; maker: string; block: bigint }[]
  orderLogs?: { orderId: bigint; adId: bigint; buyer: string; block: bigint }[]
  ads?: Record<string, ReturnType<typeof adStruct>>
  orders?: Record<string, ReturnType<typeof orderStruct>>
  tokenLogs?: { token: string; allowed: boolean; block: bigint }[]
  allowedView?: Record<string, boolean>
  disputeLogs?: { orderId: bigint; by: string; block: bigint }[]
  disputes?: Record<string, unknown>
  voted?: Record<string, boolean>
  arbiters?: string[]
}
function fakeClient(o: FakeOpts) {
  const getLogs = vi.fn(async (p: any) => {
    const from = p.fromBlock as bigint, to = p.toBlock as bigint
    const inRange = (b: bigint) => b >= from && b <= to
    if (p.event.name === 'AdCreated') {
      return (o.adLogs ?? [])
        .filter(l => inRange(l.block) && (!p.args?.maker || p.args.maker === l.maker))
        .map(l => ({ args: { adId: l.adId, maker: l.maker } }))
    }
    if (p.event.name === 'OrderOpened') {
      const adIds: bigint[] | undefined = p.args?.adId
      return (o.orderLogs ?? [])
        .filter(l => inRange(l.block)
          && (!p.args?.buyer || p.args.buyer === l.buyer)
          && (!adIds || adIds.includes(l.adId)))
        .map(l => ({ args: { orderId: l.orderId, adId: l.adId, buyer: l.buyer } }))
    }
    if (p.event.name === 'TokenAllowed') {
      return (o.tokenLogs ?? [])
        .filter(l => inRange(l.block))
        .map(l => ({ args: { token: l.token, allowed: l.allowed } }))
    }
    if (p.event.name === 'DisputeOpened') {
      return (o.disputeLogs ?? [])
        .filter(l => inRange(l.block))
        .map(l => ({ args: { orderId: l.orderId, by: l.by } }))
    }
    return []
  })
  const readContract = vi.fn(async (p: any) => {
    if (p.functionName === 'getAd') return o.ads![String(p.args[0])]
    if (p.functionName === 'getOrder') return o.orders![String(p.args[0])]
    if (p.functionName === 'tokenAllowed') return o.allowedView![String(p.args[0])] ?? false
    if (p.functionName === 'getDispute') return o.disputes![String(p.args[0])]
    if (p.functionName === 'hasVoted') return o.voted?.[`${p.args[0]}:${p.args[1]}`] ?? false
    if (p.functionName === 'ARBITER_ROLE') return '0xarbiter'
    if (p.functionName === 'hasRole') return p.args[0] === '0xarbiter' && (o.arbiters ?? []).includes(p.args[1])
    throw new Error('unexpected ' + p.functionName)
  })
  const getBlockNumber = vi.fn(async () => o.latest)
  return { getLogs, readContract, getBlockNumber } as any
}

beforeEach(() => { cfg.configured = true })

describe('fetchAds', () => {
  it('returns [] without any RPC call when not configured', async () => {
    cfg.configured = false
    const c = fakeClient({ latest: 500n })
    expect(await fetchAds(c)).toEqual([])
    expect(c.getBlockNumber).not.toHaveBeenCalled()
    expect(c.getLogs).not.toHaveBeenCalled()
    expect(c.readContract).not.toHaveBeenCalled()
  })

  it('drops ads with remaining == 0 and inactive ones', async () => {
    const c = fakeClient({
      latest: 500n,
      adLogs: [1n, 2n, 3n, 4n].map(id => ({ adId: id, maker: OTHER, block: 150n })),
      ads: {
        '1': adStruct(),
        '2': adStruct({ remaining: 0n }),
        '3': adStruct({ active: false }),
        '4': adStruct({ remaining: 70n }),
      },
    })
    const ads = await fetchAds(c)
    expect(ads.map(a => a.id)).toEqual([1n, 4n])
    expect(ads[1].remaining).toBe(70n)
  })

  it('scans from DEPLOY_BLOCK to latest in chunks of 10 000 blocks', async () => {
    const c = fakeClient({ latest: 25_099n })
    await fetchAds(c)
    const ranges = c.getLogs.mock.calls.map(([p]: any) => [p.fromBlock, p.toBlock])
    expect(ranges).toEqual([
      [100n, 10_099n],
      [10_100n, 20_099n],
      [20_100n, 25_099n],
    ])
  })

  it('dedupes ids and reads logs from chunks at boundaries', async () => {
    const c = fakeClient({
      latest: 10_200n,
      adLogs: [
        { adId: 1n, maker: OTHER, block: 10_099n },
        { adId: 2n, maker: OTHER, block: 10_100n },
      ],
      ads: { '1': adStruct(), '2': adStruct() },
    })
    expect((await fetchAds(c)).map(a => a.id)).toEqual([1n, 2n])
  })
})

describe('fetchOrdersFor', () => {
  it('returns [] without RPC when not configured', async () => {
    cfg.configured = false
    const c = fakeClient({ latest: 500n })
    expect(await fetchOrdersFor(c, ME)).toEqual([])
    expect(c.getLogs).not.toHaveBeenCalled()
  })

  it('returns orders where account is buyer or maker, with state from views', async () => {
    const c = fakeClient({
      latest: 500n,
      adLogs: [{ adId: 7n, maker: ME, block: 120n }],
      orderLogs: [
        { orderId: 1n, adId: 1n, buyer: ME, block: 130n },     // I am buyer
        { orderId: 2n, adId: 7n, buyer: OTHER, block: 140n },  // I am maker
        { orderId: 3n, adId: 9n, buyer: OTHER, block: 150n },  // unrelated
      ],
      orders: {
        '1': orderStruct({ adId: 1n, buyer: ME, state: 2 }),
        '2': orderStruct({ adId: 7n, buyer: OTHER, state: 1 }),
      },
    })
    const orders = await fetchOrdersFor(c, ME as `0x${string}`)
    expect(orders.map(o => o.id)).toEqual([1n, 2n])
    expect(orders[0].state).toBe('PAID')
    expect(orders[1].state).toBe('WAITING_PAYMENT')
  })

  it('does not duplicate an order where the account is both buyer and maker', async () => {
    const c = fakeClient({
      latest: 500n,
      adLogs: [{ adId: 7n, maker: ME, block: 120n }],
      orderLogs: [{ orderId: 5n, adId: 7n, buyer: ME, block: 130n }],
      orders: { '5': orderStruct({ adId: 7n, buyer: ME }) },
    })
    expect((await fetchOrdersFor(c, ME as `0x${string}`)).map(o => o.id)).toEqual([5n])
  })
})

describe('fetchOrder', () => {
  it('reads a single order via getOrder and maps the state name', async () => {
    const c = fakeClient({ latest: 1n, orders: { '9': orderStruct({ state: 3 }) } })
    const o = await fetchOrder(c, 9n)
    expect(o.id).toBe(9n)
    expect(o.state).toBe('RELEASED')
  })
})

describe('fix round 1', () => {
  it('calls getBlockNumber exactly once per fetchAds and per fetchOrdersFor', async () => {
    const c = fakeClient({ latest: 25_099n })
    await fetchAds(c)
    expect(c.getBlockNumber).toHaveBeenCalledTimes(1)
    const c2 = fakeClient({
      latest: 25_099n,
      adLogs: [{ adId: 7n, maker: ME, block: 120n }],
      orderLogs: [{ orderId: 1n, adId: 7n, buyer: OTHER, block: 130n }],
      orders: { '1': orderStruct({ adId: 7n, buyer: OTHER }) },
    })
    await fetchOrdersFor(c2, ME as `0x${string}`)
    expect(c2.getBlockNumber).toHaveBeenCalledTimes(1)
  })

  it('shrinks the chunk on getLogs errors and still returns the right logs', async () => {
    const c = fakeClient({
      latest: 9_999n,
      adLogs: [
        { adId: 1n, maker: OTHER, block: 150n },
        { adId: 2n, maker: OTHER, block: 5_000n },
        { adId: 3n, maker: OTHER, block: 9_900n },
      ],
      ads: { '1': adStruct(), '2': adStruct(), '3': adStruct() },
    })
    const inner = c.getLogs.getMockImplementation()!
    c.getLogs.mockImplementation(async (p: any) => {
      if ((p.toBlock as bigint) - (p.fromBlock as bigint) + 1n > 4_000n) throw new Error('range too large')
      return inner(p)
    })
    expect((await fetchAds(c)).map(a => a.id)).toEqual([1n, 2n, 3n])
  })

  it('throws once the 500-block floor is hit', async () => {
    const c = fakeClient({ latest: 9_999n })
    const sizes: bigint[] = []
    c.getLogs.mockImplementation(async (p: any) => {
      sizes.push((p.toBlock as bigint) - (p.fromBlock as bigint) + 1n)
      throw new Error('query exceeds max block range')
    })
    await expect(fetchAds(c)).rejects.toThrow('max block range')
    expect(sizes[sizes.length - 1]).toBe(500n)
  })

  it.each([
    ['429 status', Object.assign(new Error('HTTP request failed.'), { status: 429 })],
    ['rate limit text', new Error('Too Many Requests: rate limit exceeded')],
    ['timeout', Object.assign(new Error('The request took too long to respond.'), { name: 'TimeoutError' })],
    ['fetch failure', new TypeError('fetch failed')],
    ['unknown', new Error('boom')],
  ])('rethrows %s immediately without shrinking or retrying', async (_n, err) => {
    const c = fakeClient({ latest: 9_999n })
    c.getLogs.mockImplementation(async () => {
      throw err
    })
    await expect(fetchAds(c)).rejects.toBe(err)
    expect(c.getLogs).toHaveBeenCalledTimes(1)
  })

  it.each([
    'query exceeds max results 10000',
    'eth_getLogs is limited to a 10,000 block range',
    'query returned more than 10000 results',
    'Log response size exceeded',
  ])('range/limit error "%s" still shrinks the chunk', async msg => {
    const c = fakeClient({ latest: 9_999n, adLogs: [{ adId: 1n, maker: OTHER, block: 9_000n }], ads: { '1': adStruct() } })
    const inner = c.getLogs.getMockImplementation()!
    let failed = 0
    c.getLogs.mockImplementation(async (p: any) => {
      if ((p.toBlock as bigint) - (p.fromBlock as bigint) + 1n > 5_000n) {
        failed++
        throw new Error(msg)
      }
      return inner(p)
    })
    expect((await fetchAds(c)).map(a => a.id)).toEqual([1n])
    expect(failed).toBeGreaterThan(0)
  })

  it('never runs more than 8 reads at once', async () => {
    const ids = Array.from({ length: 30 }, (_, i) => BigInt(i + 1))
    const ads = Object.fromEntries(ids.map(i => [String(i), adStruct()]))
    const c = fakeClient({
      latest: 500n,
      adLogs: ids.map(adId => ({ adId, maker: OTHER, block: 150n })),
      ads,
    })
    let inFlight = 0, max = 0
    c.readContract.mockImplementation(async (p: any) => {
      inFlight++; max = Math.max(max, inFlight)
      await new Promise(r => setTimeout(r, 2))
      inFlight--
      return ads[String(p.args[0])]
    })
    expect(await fetchAds(c)).toHaveLength(30)
    expect(max).toBeLessThanOrEqual(8)
    expect(max).toBeGreaterThan(1)
  })
})

describe('fetchAllowedTokens', () => {
  const T1 = '0x3333333333333333333333333333333333333333'
  const T2 = '0x4444444444444444444444444444444444444444'
  const T3 = '0x5555555555555555555555555555555555555555'

  it('returns [] without any RPC call when not configured', async () => {
    cfg.configured = false
    const c = fakeClient({ latest: 500n })
    expect(await fetchAllowedTokens(c)).toEqual([])
    expect(c.getBlockNumber).not.toHaveBeenCalled()
    expect(c.getLogs).not.toHaveBeenCalled()
    expect(c.readContract).not.toHaveBeenCalled()
  })

  it('keeps the last state per token and confirms with the tokenAllowed view', async () => {
    const c = fakeClient({
      latest: 500n,
      tokenLogs: [
        { token: T1, allowed: true, block: 110n },
        { token: T2, allowed: true, block: 120n },
        { token: T2, allowed: false, block: 130n }, // desactivado después
        { token: T3, allowed: true, block: 140n },
      ],
      allowedView: { [T1]: true, [T2]: false, [T3]: false }, // la vista manda sobre el log
    })
    expect(await fetchAllowedTokens(c)).toEqual([T1])
    const viewCalls = c.readContract.mock.calls.map(([p]: any) => p.args[0])
    expect(viewCalls).not.toContain(T2) // último estado false: no hace falta confirmar
  })

  it('uses a single getBlockNumber and scans in chunks from DEPLOY_BLOCK', async () => {
    const c = fakeClient({
      latest: 25_099n,
      tokenLogs: [{ token: T1, allowed: true, block: 10_150n }],
      allowedView: { [T1]: true },
    })
    expect(await fetchAllowedTokens(c)).toEqual([T1])
    expect(c.getBlockNumber).toHaveBeenCalledTimes(1)
    const ranges = c.getLogs.mock.calls.map(([p]: any) => [p.fromBlock, p.toBlock])
    expect(ranges[0]).toEqual([100n, 10_099n])
  })
})

describe('fetchDisputedOrders', () => {
  it('returns [] without any RPC call when not configured', async () => {
    cfg.configured = false
    const c = fakeClient({ latest: 500n })
    expect(await fetchDisputedOrders(c)).toEqual([])
    expect(c.getBlockNumber).not.toHaveBeenCalled()
    expect(c.getLogs).not.toHaveBeenCalled()
    expect(c.readContract).not.toHaveBeenCalled()
  })

  it('keeps only orders whose CURRENT state is DISPUTED and dedupes ids', async () => {
    const c = fakeClient({
      latest: 500n,
      disputeLogs: [
        { orderId: 1n, by: ME, block: 120n },
        { orderId: 1n, by: OTHER, block: 130n }, // duplicado
        { orderId: 2n, by: ME, block: 140n },    // ya resuelta
        { orderId: 3n, by: ME, block: 150n },
      ],
      orders: {
        '1': orderStruct({ state: 6 }),
        '2': orderStruct({ state: 7 }),
        '3': orderStruct({ state: 6 }),
      },
    })
    const res = await fetchDisputedOrders(c)
    expect(res.map(o => o.id)).toEqual([1n, 3n])
    expect(res.every(o => o.state === 'DISPUTED')).toBe(true)
    expect(c.readContract.mock.calls.filter((x: any) => x[0].functionName === 'getOrder')).toHaveLength(3)
  })
})

describe('fetchDispute / fetchVoteStatus', () => {
  it('reads getDispute from the module', async () => {
    const c = fakeClient({
      latest: 1n,
      disputes: { '4': [ME, OTHER, 1, 0, false] },
    })
    const d = await fetchDispute(c, 4n)
    expect(d).toEqual({ buyer: ME, seller: OTHER, buyerVotes: 1, sellerVotes: 0, resolved: false })
  })

  it('reports hasVoted and arbiter role', async () => {
    const c = fakeClient({ latest: 1n, voted: { [`4:${ME}`]: true }, arbiters: [OTHER] })
    expect(await fetchVoteStatus(c, 4n, ME as `0x${string}`)).toEqual({ hasVoted: true, isArbiter: false })
    expect(await fetchVoteStatus(c, 4n, OTHER as `0x${string}`)).toEqual({ hasVoted: false, isArbiter: true })
  })
})
