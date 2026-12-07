import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { AdView, OrderView } from '@/lib/reads'

const BUYER = '0x00000000000000000000000000000000000000b1'
const SELLER = '0x00000000000000000000000000000000000000a1'
const STRANGER = '0x00000000000000000000000000000000000000c9'

const state = {
  wrongNetwork: false,
  pending: false,
  markPaid: vi.fn(),
  release: vi.fn(),
  cancelOrder: vi.fn(),
  expireOrder: vi.fn(),
  openDispute: vi.fn(),
}

vi.mock('@/hooks/useMarketWrite', () => ({
  useMarketWrite: () => ({ ...state }),
}))

import { OrderActions } from './OrderActions'
import { keccak256, toBytes } from 'viem'

const NOW = 1_000_000

function order(over: Partial<OrderView> = {}): OrderView {
  return {
    id: 7n, adId: 1n, buyer: BUYER, amount: 100_000000n, state: 'WAITING_PAYMENT',
    payDeadline: BigInt(NOW + 600), confirmDeadline: 0n, disputeStart: 0n, ...over,
  }
}
const ad = { maker: SELLER, paymentMethod: keccak256(toBytes('NEQUI')) } as unknown as AdView

function renderActions(o: OrderView, account: string | undefined, now = NOW) {
  return render(<OrderActions order={o} ad={ad} account={account} now={now} />)
}

beforeEach(() => {
  state.wrongNetwork = false
  state.pending = false
  for (const k of ['markPaid', 'release', 'cancelOrder', 'expireOrder', 'openDispute'] as const) {
    state[k] = vi.fn().mockResolvedValue({ ok: true, hash: '0x1' })
  }
})

const names = () => screen.queryAllByRole('button').map(b => b.textContent)

describe('OrderActions', () => {
  it('comprador en WAITING_PAYMENT ve solo Ya pagué y Cancelar orden', () => {
    renderActions(order(), BUYER)
    expect(names()).toEqual(['Ya pagué', 'Cancelar orden'])
  })

  it('vendedor en PAID ve Liberar fondos y Abrir disputa', () => {
    renderActions(order({ state: 'PAID', confirmDeadline: BigInt(NOW + 3600) }), SELLER)
    expect(names()).toEqual(['Liberar fondos', 'Abrir disputa'])
  })

  it('vencido: comprador ve Expirar orden y no Ya pagué', () => {
    renderActions(order({ payDeadline: BigInt(NOW - 1) }), BUYER)
    expect(names()).toEqual(['Expirar orden'])
    expect(screen.queryByRole('button', { name: 'Ya pagué' })).toBeNull()
  })

  it('un extraño tras el plazo ve solo Expirar orden', () => {
    renderActions(order({ payDeadline: BigInt(NOW - 1) }), STRANGER)
    expect(names()).toEqual(['Expirar orden'])
  })

  it('un extraño antes del plazo no ve botones', () => {
    renderActions(order(), STRANGER)
    expect(names()).toEqual([])
  })

  it('desconectado no ve botones y ve el aviso', () => {
    renderActions(order(), undefined)
    expect(names()).toEqual([])
    expect(screen.getByText(/conecta tu wallet/i)).toBeInTheDocument()
  })

  it('release NO llama a la escritura hasta aceptar la confirmación', async () => {
    renderActions(order({ state: 'PAID', confirmDeadline: BigInt(NOW + 3600) }), SELLER)
    fireEvent.click(screen.getByRole('button', { name: 'Liberar fondos' }))
    expect(state.release).not.toHaveBeenCalled()
    expect(screen.getByText(/¿Ya recibiste el pago en tu cuenta\?/)).toBeInTheDocument()
    expect(screen.getByText(/irreversible/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar liberación' }))
    await waitFor(() => expect(state.release).toHaveBeenCalledWith(7n))
    expect(state.release).toHaveBeenCalledTimes(1)
  })

  it('volver cancela la confirmación sin escribir', () => {
    renderActions(order({ state: 'PAID', confirmDeadline: BigInt(NOW + 3600) }), SELLER)
    fireEvent.click(screen.getByRole('button', { name: 'Liberar fondos' }))
    fireEvent.click(screen.getByRole('button', { name: 'Volver' }))
    expect(state.release).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Liberar fondos' })).toBeInTheDocument()
  })

  it('markPaid pregunta por el método y confirma en dos pasos', async () => {
    renderActions(order(), BUYER)
    fireEvent.click(screen.getByRole('button', { name: 'Ya pagué' }))
    expect(state.markPaid).not.toHaveBeenCalled()
    expect(screen.getByText('¿Ya enviaste el pago por Nequi?')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar pago' }))
    await waitFor(() => expect(state.markPaid).toHaveBeenCalledWith(7n))
  })

  it('cancel y openDispute requieren confirmación', async () => {
    renderActions(order(), BUYER)
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar orden' }))
    expect(state.cancelOrder).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar cancelación' }))
    await waitFor(() => expect(state.cancelOrder).toHaveBeenCalledWith(7n))
  })

  it('openDispute del vendedor pide confirmación', async () => {
    renderActions(order({ state: 'PAID', confirmDeadline: BigInt(NOW + 3600) }), SELLER)
    fireEvent.click(screen.getByRole('button', { name: 'Abrir disputa' }))
    expect(state.openDispute).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar disputa' }))
    await waitFor(() => expect(state.openDispute).toHaveBeenCalledWith(7n))
  })

  it('expire se ejecuta sin confirmación', async () => {
    renderActions(order({ payDeadline: BigInt(NOW - 1) }), STRANGER)
    fireEvent.click(screen.getByRole('button', { name: 'Expirar orden' }))
    await waitFor(() => expect(state.expireOrder).toHaveBeenCalledWith(7n))
  })

  it('red incorrecta deshabilita las acciones y avisa', () => {
    state.wrongNetwork = true
    renderActions(order(), BUYER)
    expect(screen.getByText('Cambia a Base Sepolia')).toBeInTheDocument()
    for (const b of screen.getAllByRole('button')) expect(b).toBeDisabled()
  })

  it('red incorrecta tras abrir la confirmación: confirmar queda deshabilitado', () => {
    const o = order({ state: 'PAID', confirmDeadline: BigInt(NOW + 3600) })
    const { rerender } = render(<OrderActions order={o} ad={ad} account={SELLER} now={NOW} />)
    fireEvent.click(screen.getByRole('button', { name: 'Liberar fondos' }))
    state.wrongNetwork = true
    rerender(<OrderActions order={o} ad={ad} account={SELLER} now={NOW} />)
    const confirm = screen.getByRole('button', { name: 'Confirmar liberación' })
    expect(confirm).toBeDisabled()
    fireEvent.click(confirm)
    expect(state.release).not.toHaveBeenCalled()
  })

  it('pending deshabilita los botones', () => {
    state.pending = true
    renderActions(order(), BUYER)
    for (const b of screen.getAllByRole('button')) expect(b).toBeDisabled()
  })

  it('muestra error del resultado', async () => {
    state.expireOrder = vi.fn().mockResolvedValue({ ok: false, error: 'La orden aún no ha expirado' })
    renderActions(order({ payDeadline: BigInt(NOW - 1) }), STRANGER)
    fireEvent.click(screen.getByRole('button', { name: 'Expirar orden' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('La orden aún no ha expirado')
  })

  it('muestra aviso de confirmación pendiente (unconfirmed)', async () => {
    state.expireOrder = vi
      .fn()
      .mockResolvedValue({ ok: false, error: 'Transacción enviada, confirmación pendiente', unconfirmed: true, hash: '0x1' })
    renderActions(order({ payDeadline: BigInt(NOW - 1) }), STRANGER)
    fireEvent.click(screen.getByRole('button', { name: 'Expirar orden' }))
    expect(await screen.findByText(/confirmación pendiente/i)).toBeInTheDocument()
  })

  it('muestra éxito tras una acción ok', async () => {
    renderActions(order({ payDeadline: BigInt(NOW - 1) }), STRANGER)
    fireEvent.click(screen.getByRole('button', { name: 'Expirar orden' }))
    expect(await screen.findByText(/transacción confirmada/i)).toBeInTheDocument()
  })

  it('no ejecuta si la acción dejó de estar disponible al confirmar (datos viejos)', async () => {
    const o = order({ state: 'PAID', confirmDeadline: BigInt(NOW + 3600) })
    const { rerender } = render(<OrderActions order={o} ad={ad} account={SELLER} now={NOW} />)
    fireEvent.click(screen.getByRole('button', { name: 'Liberar fondos' }))
    rerender(<OrderActions order={order({ state: 'RELEASED' })} ad={ad} account={SELLER} now={NOW} />)
    expect(screen.queryByRole('button', { name: 'Confirmar liberación' })).toBeNull()
    expect(state.release).not.toHaveBeenCalled()
  })
})
