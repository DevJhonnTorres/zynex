import { describe, it, expect } from 'vitest'
import { GENERIC_WRITE_ERROR, mapWriteError } from './write-errors'

const revert = (reason: string) => ({
  shortMessage: `The contract function "openOrder" reverted with the following reason:\n${reason}`,
})

describe('mapWriteError', () => {
  it.each([
    ['below min fill', 'El monto es menor al mínimo por compra'],
    ['exceeds remaining', 'El monto supera lo disponible en el anuncio'],
    ['max fills reached', 'El anuncio ya alcanzó el máximo de compras'],
    ['open order exists', 'Ya tienes una orden abierta en este anuncio'],
    ['token not allowed', 'Este token no está permitido'],
    ['invalid state', 'La orden no está en un estado que permita esta acción'],
    ['pay deadline passed', 'El plazo de pago ya venció'],
    ['not maker', 'Solo el vendedor puede hacer esto'],
    ['dispute not stale', 'La disputa aún no puede resolverse por vencimiento'],
    ['already voted', 'Ya votaste en esta disputa'],
    ['arbiter already voted', 'Otro árbitro ya votó en esta disputa'],
    ['already resolved', 'La disputa ya fue resuelta'],
    ['not a voter', 'Solo el comprador, el vendedor o un árbitro pueden votar'],
    ['invalid winner', 'El ganador elegido no es válido'],
    ['dispute not found', 'La disputa no existe'],
  ])('mapea "%s"', (reason, msg) => {
    expect(mapWriteError(revert(reason))).toBe(msg)
  })

  it('rechazo del usuario', () => {
    expect(mapWriteError({ name: 'UserRejectedRequestError', shortMessage: 'User rejected the request.' })).toBe(
      'Rechazaste la transacción en tu wallet',
    )
  })

  it('desconocido -> genérico', () => {
    expect(mapWriteError(new Error('boom'))).toBe(GENERIC_WRITE_ERROR)
    expect(mapWriteError(undefined)).toBe(GENERIC_WRITE_ERROR)
  })
})
