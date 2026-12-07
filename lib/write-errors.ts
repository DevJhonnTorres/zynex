export const GENERIC_WRITE_ERROR = 'No se pudo completar la transacción. Inténtalo de nuevo'
export const PENDING_CONFIRMATION = 'Transacción enviada, confirmación pendiente'

/** Textos de revert de MarketP2P.sol -> mensaje en español. Orden: más específico primero. */
const REVERTS: [string, string][] = [
  ['below min fill', 'El monto es menor al mínimo por compra'],
  ['exceeds remaining', 'El monto supera lo disponible en el anuncio'],
  ['max fills reached', 'El anuncio ya alcanzó el máximo de compras'],
  ['open order exists', 'Ya tienes una orden abierta en este anuncio'],
  ['last fill must take remainder', 'Esta es la última compra permitida: debes tomar todo el saldo restante'],
  ['maker cannot buy', 'No puedes comprar en tu propio anuncio'],
  ['token not allowed', 'Este token no está permitido'],
  ['ad not active', 'El anuncio ya no está activo'],
  ['ad not found', 'El anuncio no existe'],
  ['zero amount', 'El monto debe ser mayor a cero'],
  ['zero price', 'El precio debe ser mayor a cero'],
  ['invalid window', 'La ventana de pago no es válida'],
  ['fee-on-transfer token', 'Este token cobra comisión por transferencia y no es compatible'],
  ['pay deadline passed', 'El plazo de pago ya venció'],
  ['not expired', 'La orden aún no ha expirado'],
  ['confirm window open', 'El vendedor aún tiene tiempo para confirmar'],
  ['dispute not stale', 'La disputa aún no puede resolverse por vencimiento'],
  ['invalid state', 'La orden no está en un estado que permita esta acción'],
  ['not maker', 'Solo el vendedor puede hacer esto'],
  ['not buyer', 'Solo el comprador puede hacer esto'],
  ['arbiter already voted', 'Otro árbitro ya votó en esta disputa'],
  ['already voted', 'Ya votaste en esta disputa'],
  ['already resolved', 'La disputa ya fue resuelta'],
  ['dispute not found', 'La disputa no existe'],
  ['not a voter', 'Solo el comprador, el vendedor o un árbitro pueden votar'],
  ['invalid winner', 'El ganador elegido no es válido'],
  ['not participant', 'Solo los participantes de la orden pueden hacer esto'],
  ['insufficient allowance', 'Aprobación del token insuficiente'],
  ['transfer amount exceeds balance', 'Saldo del token insuficiente'],
]

/** Traduce un error de escritura (revert, rechazo, gas) a un mensaje en español. */
export function mapWriteError(err: unknown): string {
  const e = err as { name?: string; shortMessage?: string; message?: string; details?: string; cause?: { name?: string; message?: string; shortMessage?: string } }
  const text = [e?.name, e?.cause?.name, e?.shortMessage, e?.message, e?.details, e?.cause?.shortMessage, e?.cause?.message]
    .filter(Boolean)
    .join(' ')
  if (/UserRejected|User rejected|user denied|denied transaction/i.test(text)) {
    return 'Rechazaste la transacción en tu wallet'
  }
  const lower = text.toLowerCase()
  for (const [needle, msg] of REVERTS) if (lower.includes(needle)) return msg
  if (/insufficient funds/i.test(text)) return 'Fondos insuficientes para pagar el gas'
  return GENERIC_WRITE_ERROR
}
