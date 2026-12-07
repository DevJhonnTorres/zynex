import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { OrderView } from '@/lib/reads'

const BUYER = '0x00000000000000000000000000000000000000b1'
const SELLER = '0x00000000000000000000000000000000000000a1'
const ARBITER = '0x00000000000000000000000000000000000000f1'
const STRANGER = '0x00000000000000000000000000000000000000c9'

const write = {
  wrongNetwork: false,
  pending: false,
  vote: vi.fn(),
  resolveStaleDispute: vi.fn(),
}
vi.mock('@/hooks/useMarketWrite', () => ({ useMarketWrite: () => ({ ...write }) }))

const dq: { data: any; isLoading: boolean; isError: boolean } = { data: undefined, isLoading: false, isError: false }
vi.mock('@/hooks/useDisputes', () => ({ useDispute: () => dq }))

import { VotePanel } from './VotePanel'

const START = 1_000_000
const WEEK = 7 * 24 * 3600

function order(over: Partial<OrderView> = {}): OrderView {
  return {
    id: 7n, adId: 1n, buyer: BUYER, amount: 100_000000n, state: 'DISPUTED',
    payDeadline: 0n, confirmDeadline: 0n, disputeStart: BigInt(START), ...over,
  }
}

function setDispute(over: Record<string, unknown> = {}, status: Record<string, unknown> = {}) {
  dq.data = {
    dispute: { buyer: BUYER, seller: SELLER, buyerVotes: 1, sellerVotes: 0, resolved: false, ...over },
    hasVoted: false,
    isArbiter: false,
    ...status,
  }
}

const renderPanel = (account: string | undefined, o = order(), now = START + 10) =>
  render(<VotePanel order={o} account={account} now={now} />)

beforeEach(() => {
  write.wrongNetwork = false
  write.pending = false
  write.vote = vi.fn().mockResolvedValue({ ok: true, hash: '0x1' })
  write.resolveStaleDispute = vi.fn().mockResolvedValue({ ok: true, hash: '0x2' })
  dq.isLoading = false
  dq.isError = false
  setDispute()
})

describe('VotePanel', () => {
  it('muestra los votos actuales', () => {
    setDispute({ buyerVotes: 1, sellerVotes: 0 })
    renderPanel(STRANGER)
    expect(screen.getByText(/comprador: 1/i)).toBeInTheDocument()
    expect(screen.getByText(/vendedor: 0/i)).toBeInTheDocument()
  })

  it.each([
    ['comprador', BUYER, {}],
    ['vendedor', SELLER, {}],
    ['árbitro', ARBITER, { isArbiter: true }],
  ])('deja votar al %s', (_n, account, status) => {
    setDispute({}, status)
    renderPanel(account)
    expect(screen.getByRole('button', { name: 'A favor del comprador' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'A favor del vendedor' })).toBeInTheDocument()
  })

  it('un extraño no ve botones de voto', () => {
    renderPanel(STRANGER)
    expect(screen.queryByRole('button', { name: /a favor del/i })).toBeNull()
  })

  it('desconectado no ve botones de voto', () => {
    renderPanel(undefined)
    expect(screen.queryByRole('button', { name: /a favor del/i })).toBeNull()
    expect(screen.getByText(/conecta tu wallet/i)).toBeInTheDocument()
  })

  it('oculta el panel de voto si ya votó', () => {
    setDispute({}, { hasVoted: true })
    renderPanel(BUYER)
    expect(screen.queryByRole('button', { name: /a favor del/i })).toBeNull()
    expect(screen.getByText(/ya votaste/i)).toBeInTheDocument()
  })

  it('oculta el voto si la disputa ya está resuelta', () => {
    setDispute({ resolved: true })
    renderPanel(BUYER)
    expect(screen.queryByRole('button', { name: /a favor del/i })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Resolver por plazo vencido' })).toBeNull()
  })

  it('votar no llama a la escritura antes de la confirmación', () => {
    renderPanel(BUYER)
    fireEvent.click(screen.getByRole('button', { name: 'A favor del comprador' }))
    expect(write.vote).not.toHaveBeenCalled()
    expect(screen.getByText(/tu voto es definitivo/i)).toBeInTheDocument()
    expect(screen.getByText(/comprador recibe el monto menos 1%/i)).toBeInTheDocument()
  })

  it('confirmar vota por el comprador con su dirección del módulo', async () => {
    renderPanel(SELLER)
    fireEvent.click(screen.getByRole('button', { name: 'A favor del comprador' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar voto' }))
    await waitFor(() => expect(write.vote).toHaveBeenCalledWith(7n, BUYER))
  })

  it('confirmar vota por el vendedor y muestra el efecto', async () => {
    renderPanel(BUYER)
    fireEvent.click(screen.getByRole('button', { name: 'A favor del vendedor' }))
    expect(screen.getByText(/el monto vuelve al anuncio \(se lista de nuevo si el anuncio sigue activo\) y solo llega a la wallet del vendedor si el anuncio está cerrado; sin comisión/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar voto' }))
    await waitFor(() => expect(write.vote).toHaveBeenCalledWith(7n, SELLER))
  })

  it('Volver cancela la confirmación sin escribir', () => {
    renderPanel(BUYER)
    fireEvent.click(screen.getByRole('button', { name: 'A favor del comprador' }))
    fireEvent.click(screen.getByRole('button', { name: 'Volver' }))
    expect(write.vote).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'A favor del comprador' })).toBeInTheDocument()
  })

  it('red equivocada: avisa y no deja votar', () => {
    write.wrongNetwork = true
    renderPanel(BUYER)
    expect(screen.getByText('Cambia a Base Sepolia')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'A favor del comprador' })).toBeDisabled()
  })

  it('error de escritura se muestra', async () => {
    write.vote = vi.fn().mockResolvedValue({ ok: false, error: 'Ya votaste en esta disputa' })
    renderPanel(BUYER)
    fireEvent.click(screen.getByRole('button', { name: 'A favor del comprador' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar voto' }))
    expect(await screen.findByText('Ya votaste en esta disputa')).toBeInTheDocument()
  })

  it('plazo vencido: deshabilitado antes de 7 días', () => {
    renderPanel(STRANGER, order(), START + WEEK - 1)
    expect(screen.getByRole('button', { name: 'Resolver por plazo vencido' })).toBeDisabled()
  })

  it('plazo vencido: habilitado exactamente a disputeStart + 7 días', () => {
    renderPanel(STRANGER, order(), START + WEEK)
    expect(screen.getByRole('button', { name: 'Resolver por plazo vencido' })).toBeEnabled()
    expect(screen.getByText(/gana el vendedor/i)).toBeInTheDocument()
  })

  it('plazo vencido: el primer clic solo abre la confirmación y no escribe', () => {
    renderPanel(STRANGER, order(), START + WEEK)
    fireEvent.click(screen.getByRole('button', { name: 'Resolver por plazo vencido' }))
    expect(write.resolveStaleDispute).not.toHaveBeenCalled()
    expect(screen.getByText(/no se puede deshacer/i)).toBeInTheDocument()
    expect(screen.getByText(/anula cualquier voto pendiente/i)).toBeInTheDocument()
    expect(screen.getByText(/el monto vuelve al anuncio \(se lista de nuevo si sigue activo\) y solo llega a la wallet del vendedor si el anuncio está cerrado; sin comisión/i)).toBeInTheDocument()
  })

  it('plazo vencido: confirmar llama una sola vez con el id, aun con doble clic', async () => {
    renderPanel(STRANGER, order(), START + WEEK)
    fireEvent.click(screen.getByRole('button', { name: 'Resolver por plazo vencido' }))
    const confirm = screen.getByRole('button', { name: 'Confirmar resolución por plazo vencido' })
    fireEvent.click(confirm)
    fireEvent.click(confirm)
    await waitFor(() => expect(write.resolveStaleDispute).toHaveBeenCalledTimes(1))
    expect(write.resolveStaleDispute).toHaveBeenCalledWith(7n)
  })

  it('plazo vencido: cancelar cierra el panel sin escribir', () => {
    renderPanel(STRANGER, order(), START + WEEK)
    fireEvent.click(screen.getByRole('button', { name: 'Resolver por plazo vencido' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(write.resolveStaleDispute).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Confirmar resolución por plazo vencido' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Resolver por plazo vencido' })).toBeInTheDocument()
  })

  it('plazo vencido: el panel desaparece si la disputa se resuelve', () => {
    const { rerender } = renderPanel(STRANGER, order(), START + WEEK)
    fireEvent.click(screen.getByRole('button', { name: 'Resolver por plazo vencido' }))
    setDispute({ resolved: true })
    rerender(<VotePanel order={order()} account={STRANGER} now={START + WEEK} />)
    expect(screen.queryByRole('button', { name: 'Confirmar resolución por plazo vencido' })).toBeNull()
  })

  it('plazo vencido: no se ofrece si la orden no está en disputa', () => {
    renderPanel(STRANGER, order({ state: 'RESOLVED' }), START + WEEK + 5)
    expect(screen.queryByRole('button', { name: 'Resolver por plazo vencido' })).toBeNull()
  })
})
