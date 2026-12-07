export type OrderStateName =
  | 'NONE' | 'WAITING_PAYMENT' | 'PAID' | 'RELEASED'
  | 'CANCELLED' | 'EXPIRED' | 'DISPUTED' | 'RESOLVED'

const STATES: OrderStateName[] = [
  'NONE', 'WAITING_PAYMENT', 'PAID', 'RELEASED',
  'CANCELLED', 'EXPIRED', 'DISPUTED', 'RESOLVED',
]

export const ORDER_STATE_LABELS: Record<OrderStateName, string> = {
  NONE: 'Sin orden',
  WAITING_PAYMENT: 'Esperando pago',
  PAID: 'Pagada',
  RELEASED: 'Liberada',
  CANCELLED: 'Cancelada',
  EXPIRED: 'Expirada',
  DISPUTED: 'En disputa',
  RESOLVED: 'Resuelta',
}

export const FEE_BPS = 100n
export const MIN_FILL_BPS = 3000n
export const MAX_FILLS = 3
/** MarketP2P.DISPUTE_TIMEOUT (7 días) en segundos. */
export const DISPUTE_TIMEOUT = 7n * 24n * 3600n

export function orderStateName(n: number): OrderStateName {
  const s = STATES[n]
  if (!s) throw new Error(`Estado de orden desconocido: ${n}`)
  return s
}

export function calcFee(amount: bigint): { fee: bigint; net: bigint } {
  const fee = (amount * FEE_BPS) / 10000n
  return { fee, net: amount - fee }
}

export function minFill(total: bigint): bigint {
  return (total * MIN_FILL_BPS) / 10000n
}

/** Total en COP (price con 6 decimales por unidad de token) con separador de miles. */
export function formatCop(priceE6: bigint, amount: bigint, tokenDecimals: number): string {
  const cop = (priceE6 * amount) / 10n ** BigInt(tokenDecimals) / 1_000_000n
  return cop.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

export function validateFill(
  ad: { remaining: bigint; minFill: bigint; fills: number },
  amount: bigint,
): string | null {
  if (amount <= 0n) return 'Ingresa un monto mayor a cero'
  if (amount > ad.remaining) return 'El monto supera lo disponible en el anuncio'
  if (ad.fills >= MAX_FILLS - 1 && amount !== ad.remaining) {
    return 'Esta es la última compra permitida: debes tomar todo el saldo restante'
  }
  if (amount !== ad.remaining && amount < ad.minFill) {
    return 'El monto es menor al mínimo por compra'
  }
  return null
}

export type OrderAction = 'markPaid' | 'cancel' | 'expire' | 'release' | 'openDispute' | 'vote'

export function availableActions(
  order: { buyer: string; state: OrderStateName | number; payDeadline: bigint; confirmDeadline: bigint },
  ad: { maker: string },
  account: string | undefined,
  nowSec: number,
): OrderAction[] {
  if (!account) return []
  const me = account.toLowerCase()
  const isBuyer = me === order.buyer.toLowerCase()
  const isSeller = me === ad.maker.toLowerCase()
  const state = typeof order.state === 'number' ? orderStateName(order.state) : order.state
  const now = BigInt(Math.floor(nowSec))
  const actions: OrderAction[] = []

  // expireOrder es permissionless: cualquier cuenta conectada puede expirar.
  if (state === 'WAITING_PAYMENT' && now > order.payDeadline) return ['expire']
  if (!isBuyer && !isSeller) return []

  if (state === 'WAITING_PAYMENT') {
    if (isBuyer) actions.push('markPaid', 'cancel')
  } else if (state === 'PAID') {
    if (isSeller) actions.push('release', 'openDispute')
    else if (now > order.confirmDeadline) actions.push('openDispute')
  } else if (state === 'DISPUTED') {
    actions.push('vote')
  }
  return actions
}
