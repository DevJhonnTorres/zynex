import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { AdView } from '@/lib/reads'

const state = {
  orders: [] as { adId: bigint; state: string }[],
  address: '0x00000000000000000000000000000000000000b1' as string | undefined,
  wrongNetwork: false,
  openOrder: vi.fn(),
}

vi.mock('wagmi', () => ({
  useAccount: () => ({ address: state.address, isConnected: Boolean(state.address) }),
}))
vi.mock('@/hooks/useMarketWrite', () => ({
  useMarketWrite: () => ({
    openOrder: state.openOrder,
    wrongNetwork: state.wrongNetwork,
    pending: false,
  }),
}))
vi.mock('@/hooks/useOrders', () => ({
  useOrders: () => ({ data: state.orders }),
}))
vi.mock('@/hooks/useTokenInfo', () => ({
  useTokenInfo: () => ({ symbol: 'USDT', decimals: 6 }),
}))

import { OpenOrderForm } from './OpenOrderForm'

const MAKER = '0x00000000000000000000000000000000000000a1' as const

function ad(over: Partial<AdView> = {}): AdView {
  return {
    id: 1n,
    maker: MAKER,
    token: '0x00000000000000000000000000000000000000c1',
    active: true,
    fiat: '0x434f50',
    paymentWindow: 1800,
    fills: 0,
    paymentMethod: '0x00',
    total: 1000_000000n,
    minFill: 300_000000n,
    remaining: 1000_000000n,
    price: 4000_000000n,
    ...over,
  } as AdView
}

function type(value: string) {
  fireEvent.change(screen.getByLabelText(/monto/i), { target: { value } })
}

beforeEach(() => {
  state.address = '0x00000000000000000000000000000000000000b1'
  state.wrongNetwork = false
  state.orders = []
  state.openOrder = vi.fn().mockResolvedValue({ ok: true, hash: '0x1' })
})

describe('OpenOrderForm', () => {
  it('monto bajo el mínimo muestra el error de validateFill y deshabilita', () => {
    render(<OpenOrderForm ad={ad()} />)
    type('100')
    expect(screen.getByText('El monto es menor al mínimo por compra')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /abrir orden/i })).toBeDisabled()
  })

  it('tercera compra con monto distinto del remanente muestra error', () => {
    render(<OpenOrderForm ad={ad({ fills: 2, remaining: 400_000000n })} />)
    type('350')
    expect(screen.getByText(/última compra permitida/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /abrir orden/i })).toBeDisabled()
  })

  it('monto mayor al remanente muestra error', () => {
    render(<OpenOrderForm ad={ad()} />)
    type('1001')
    expect(screen.getByText('El monto supera lo disponible en el anuncio')).toBeInTheDocument()
  })

  it('monto válido habilita el botón, muestra vista previa y envía openOrder', async () => {
    render(<OpenOrderForm ad={ad()} />)
    type('500')
    const btn = screen.getByRole('button', { name: /abrir orden/i })
    expect(btn).toBeEnabled()
    expect(screen.getByText(/2\.000\.000/)).toBeInTheDocument() // 500 * 4000 COP
    expect(screen.getByText(/^5 USDT$/)).toBeInTheDocument() // fee 1%
    expect(screen.getByText(/^495 USDT$/)).toBeInTheDocument() // neto
    fireEvent.click(btn)
    await waitFor(() => expect(state.openOrder).toHaveBeenCalledWith(1n, 500_000000n))
    expect(await screen.findByRole('link', { name: /ver mis órdenes/i })).toHaveAttribute('href', '/ordenes')
  })

  it('red equivocada deshabilita el botón con el aviso', () => {
    state.wrongNetwork = true
    render(<OpenOrderForm ad={ad()} />)
    type('500')
    expect(screen.getByText('Cambia a Base Sepolia')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /abrir orden/i })).toBeDisabled()
  })

  it('wallet desconectada muestra Conecta tu wallet y deshabilita', () => {
    state.address = undefined
    render(<OpenOrderForm ad={ad()} />)
    type('500')
    expect(screen.getByText('Conecta tu wallet')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /abrir orden/i })).toBeDisabled()
  })

  it('el maker no puede abrir orden en su propio anuncio', () => {
    state.address = MAKER
    render(<OpenOrderForm ad={ad()} />)
    expect(screen.getByText(/no puedes comprar en tu propio anuncio/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /abrir orden/i })).not.toBeInTheDocument()
  })

  it('rechaza más decimales que el token sin redondear', () => {
    render(<OpenOrderForm ad={ad()} />)
    type('500.0000005')
    expect(screen.getByText('Máximo 6 decimales')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /abrir orden/i })).toBeDisabled()
  })

  it('orden abierta propia en el anuncio bloquea el envío', () => {
    state.orders = [{ adId: 1n, state: 'PAID' }]
    render(<OpenOrderForm ad={ad()} />)
    type('500')
    expect(screen.getByText('Ya tienes una orden abierta en este anuncio')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /abrir orden/i })).toBeDisabled()
  })

  it('una orden terminal o de otro anuncio no bloquea', () => {
    state.orders = [{ adId: 1n, state: 'RELEASED' }, { adId: 2n, state: 'PAID' }]
    render(<OpenOrderForm ad={ad()} />)
    type('500')
    expect(screen.getByRole('button', { name: /abrir orden/i })).toBeEnabled()
  })

  it('anuncio inactivo o con 3 compras deshabilita', () => {
    const { unmount } = render(<OpenOrderForm ad={ad({ active: false })} />)
    type('500')
    expect(screen.getByRole('button', { name: /abrir orden/i })).toBeDisabled()
    unmount()
    render(<OpenOrderForm ad={ad({ fills: 3 })} />)
    type('500')
    expect(screen.getByRole('button', { name: /abrir orden/i })).toBeDisabled()
  })
})
