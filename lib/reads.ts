import { getAbiItem, type Address } from 'viem'
import { MarketP2PAbi } from '@/lib/abi/MarketP2P'
import { DisputeModuleV2Abi } from '@/lib/abi/DisputeModuleV2'
import { DEPLOY_BLOCK, DISPUTE_ADDRESS, MARKET_ADDRESS, isConfigured } from '@/lib/config'
import { orderStateName, type OrderStateName } from '@/lib/market'

/** El RPC público limita el rango de eth_getLogs: se recorre en tramos. */
export const LOG_CHUNK = 10_000n

export interface AdView {
  id: bigint
  maker: Address
  token: Address
  active: boolean
  fiat: `0x${string}`
  paymentWindow: number
  fills: number
  paymentMethod: `0x${string}`
  total: bigint
  minFill: bigint
  remaining: bigint
  price: bigint
}

export interface OrderView {
  id: bigint
  adId: bigint
  buyer: Address
  amount: bigint
  state: OrderStateName
  payDeadline: bigint
  confirmDeadline: bigint
  disputeStart: bigint
}

export interface DisputeView {
  buyer: Address
  seller: Address
  buyerVotes: number
  sellerVotes: number
  resolved: boolean
}

export interface VoteStatus {
  hasVoted: boolean
  isArbiter: boolean
}

/** Subconjunto del PublicClient de viem que usamos (facilita el fake en tests). */
export interface ReadClient {
  getBlockNumber(): Promise<bigint>
  getLogs(params: any): Promise<any[]>
  readContract(params: any): Promise<any>
}

const adCreatedEvent = getAbiItem({ abi: MarketP2PAbi, name: 'AdCreated' })
const orderOpenedEvent = getAbiItem({ abi: MarketP2PAbi, name: 'OrderOpened' })
const disputeOpenedEvent = getAbiItem({ abi: MarketP2PAbi, name: 'DisputeOpened' })
const tokenAllowedEvent = getAbiItem({ abi: MarketP2PAbi, name: 'TokenAllowed' })

/** Tamaño mínimo de tramo al reducir por errores de rango/límite del RPC. */
export const MIN_LOG_CHUNK = 500n
export const MAX_CONCURRENT_READS = 8

function errorText(err: unknown): string {
  const parts: string[] = []
  let e: any = err
  for (let i = 0; e && i < 4; i++, e = e.cause) {
    parts.push(String(e.message ?? ''), String(e.shortMessage ?? ''), String(e.details ?? ''), String(e.name ?? ''))
    if (e.status !== undefined) parts.push(`status ${e.status}`)
  }
  return parts.join(' ')
}

// Límite de peticiones o fallo de red: reducir el tramo solo multiplicaría las llamadas.
const THROTTLE_OR_NETWORK_RE =
  /\b429\b|rate.?limit|too many requests|timeout|timed out|fetch failed|failed to fetch|network|econn|enotfound|socket|http request failed/i
// El RPC rechaza el tamaño de la consulta (rango de bloques o de resultado).
const RANGE_LIMIT_RE =
  /block range|range (is )?too|range (limit|exceed)|result size|response size|query returned more than|more than \d+ results|too many (results|logs)|exceed|too large|limit/i

/** ¿Vale la pena reintentar con un tramo menor? Solo para errores de rango/límite del RPC. */
export function isRangeLimitError(err: unknown): boolean {
  const text = errorText(err)
  if (THROTTLE_OR_NETWORK_RE.test(text)) return false
  return RANGE_LIMIT_RE.test(text)
}

/**
 * Recorre DEPLOY_BLOCK..latest en tramos. Si getLogs falla por un límite de rango/tamaño del RPC,
 * reduce el tramo a la mitad y reintenta ese rango, hasta MIN_LOG_CHUNK; entonces propaga el error.
 * Cualquier otro error (429, red, timeouts) se propaga de inmediato.
 */
async function scanLogs(
  client: ReadClient,
  event: unknown,
  latest: bigint,
  args?: Record<string, unknown>,
): Promise<any[]> {
  const out: any[] = []
  let size = LOG_CHUNK
  let from = DEPLOY_BLOCK
  while (from <= latest) {
    const to = from + size - 1n < latest ? from + size - 1n : latest
    try {
      const logs = await client.getLogs({
        address: MARKET_ADDRESS,
        event,
        args,
        fromBlock: from,
        toBlock: to,
      })
      out.push(...logs)
      from = to + 1n
    } catch (err) {
      if (size <= MIN_LOG_CHUNK || !isRangeLimitError(err)) throw err
      size = size / 2n < MIN_LOG_CHUNK ? MIN_LOG_CHUNK : size / 2n
    }
  }
  return out
}

/** Ejecuta `fn` sobre `items` con a lo sumo `limit` en vuelo; falla rápido (sin allSettled). */
export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const i = next++
      results[i] = await fn(items[i])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}

function uniq(ids: bigint[]): bigint[] {
  return [...new Set(ids)]
}

async function readAd(client: ReadClient, id: bigint): Promise<AdView> {
  const a = await client.readContract({
    address: MARKET_ADDRESS, abi: MarketP2PAbi, functionName: 'getAd', args: [id],
  })
  return { ...a, id } as AdView
}

async function readOrder(client: ReadClient, id: bigint): Promise<OrderView> {
  const o = await client.readContract({
    address: MARKET_ADDRESS, abi: MarketP2PAbi, functionName: 'getOrder', args: [id],
  })
  return { ...o, id, state: orderStateName(Number(o.state)) } as OrderView
}

async function adsByIds(client: ReadClient, ids: bigint[]): Promise<AdView[]> {
  return mapLimit(ids, MAX_CONCURRENT_READS, id => readAd(client, id))
}

/** Anuncios activos con saldo disponible. Estado siempre desde `getAd`. */
export async function fetchAds(client: ReadClient): Promise<AdView[]> {
  if (!isConfigured()) return []
  const latest = await client.getBlockNumber()
  const logs = await scanLogs(client, adCreatedEvent, latest)
  const ads = await adsByIds(client, uniq(logs.map(l => l.args.adId as bigint)))
  return ads.filter(a => a.active && a.remaining > 0n)
}

/** Todos los anuncios creados por `maker` (incluye cerrados/agotados). */
export async function fetchAdsByMaker(client: ReadClient, maker: Address): Promise<AdView[]> {
  if (!isConfigured()) return []
  const latest = await client.getBlockNumber()
  const logs = await scanLogs(client, adCreatedEvent, latest, { maker })
  return adsByIds(client, uniq(logs.map(l => l.args.adId as bigint)))
}

export async function fetchAd(client: ReadClient, id: bigint): Promise<AdView> {
  return readAd(client, id)
}

export async function fetchOrder(client: ReadClient, id: bigint): Promise<OrderView> {
  return readOrder(client, id)
}

/** Órdenes donde `account` es comprador o maker del anuncio. */
export async function fetchOrdersFor(client: ReadClient, account: Address): Promise<OrderView[]> {
  if (!isConfigured()) return []
  const latest = await client.getBlockNumber()
  const buyerLogs = await scanLogs(client, orderOpenedEvent, latest, { buyer: account })
  const adLogs = await scanLogs(client, adCreatedEvent, latest, { maker: account })
  const myAdIds = uniq(adLogs.map(l => l.args.adId as bigint))
  const makerLogs = myAdIds.length
    ? await scanLogs(client, orderOpenedEvent, latest, { adId: myAdIds })
    : []
  const ids = uniq([...buyerLogs, ...makerLogs].map(l => l.args.orderId as bigint))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  return mapLimit(ids, MAX_CONCURRENT_READS, id => readOrder(client, id))
}

/**
 * Tokens permitidos para crear anuncios: último estado por token según los logs
 * `TokenAllowed`, confirmado con la vista `tokenAllowed` (la vista manda).
 */
export async function fetchAllowedTokens(client: ReadClient): Promise<Address[]> {
  if (!isConfigured()) return []
  const latest = await client.getBlockNumber()
  const logs = await scanLogs(client, tokenAllowedEvent, latest)
  const last = new Map<string, { token: Address; allowed: boolean }>()
  for (const l of logs) {
    const token = l.args.token as Address
    last.set(token.toLowerCase(), { token, allowed: Boolean(l.args.allowed) })
  }
  const candidates = [...last.values()].filter(t => t.allowed).map(t => t.token)
  const confirmed = await mapLimit(candidates, MAX_CONCURRENT_READS, async token => {
    const ok = await client.readContract({
      address: MARKET_ADDRESS, abi: MarketP2PAbi, functionName: 'tokenAllowed', args: [token],
    })
    return ok === true
  })
  return candidates.filter((_, i) => confirmed[i])
}

/**
 * Órdenes actualmente en disputa: ids desde los logs `DisputeOpened`, estado siempre
 * desde `getOrder` (las ya resueltas se descartan).
 */
export async function fetchDisputedOrders(client: ReadClient): Promise<OrderView[]> {
  if (!isConfigured()) return []
  const latest = await client.getBlockNumber()
  const logs = await scanLogs(client, disputeOpenedEvent, latest)
  const ids = uniq(logs.map(l => l.args.orderId as bigint))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  const orders = await mapLimit(ids, MAX_CONCURRENT_READS, id => readOrder(client, id))
  return orders.filter(o => o.state === 'DISPUTED')
}

/** Estado de la disputa en el módulo (`getDispute`). */
export async function fetchDispute(client: ReadClient, orderId: bigint): Promise<DisputeView> {
  const r = await client.readContract({
    address: DISPUTE_ADDRESS, abi: DisputeModuleV2Abi, functionName: 'getDispute', args: [orderId],
  })
  const [buyer, seller, buyerVotes, sellerVotes, resolved] = r as readonly [Address, Address, number | bigint, number | bigint, boolean]
  return { buyer, seller, buyerVotes: Number(buyerVotes), sellerVotes: Number(sellerVotes), resolved: Boolean(resolved) }
}

/** ¿`account` tiene el rol de árbitro? (`hasRole(ARBITER_ROLE, account)` en el módulo). */
export async function fetchIsArbiter(client: ReadClient, account: Address): Promise<boolean> {
  const role = await client.readContract({
    address: DISPUTE_ADDRESS, abi: DisputeModuleV2Abi, functionName: 'ARBITER_ROLE',
  })
  const has = await client.readContract({
    address: DISPUTE_ADDRESS, abi: DisputeModuleV2Abi, functionName: 'hasRole', args: [role, account],
  })
  return has === true
}

/** Si `account` ya votó en la disputa y si es árbitro. */
export async function fetchVoteStatus(
  client: ReadClient,
  orderId: bigint,
  account: Address,
): Promise<VoteStatus> {
  const [voted, isArbiter] = await Promise.all([
    client.readContract({
      address: DISPUTE_ADDRESS, abi: DisputeModuleV2Abi, functionName: 'hasVoted', args: [orderId, account],
    }),
    fetchIsArbiter(client, account),
  ])
  return { hasVoted: voted === true, isArbiter }
}
