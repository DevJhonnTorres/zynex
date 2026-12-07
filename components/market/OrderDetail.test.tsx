import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { keccak256, toBytes } from 'viem'
import type { AdView, OrderView } from '@/lib/reads'

const BUYER = '0x00000000000000000000000000000000000000b1'
const SELLER = '0x00000000000000000000000000000000000000a1'
const state = {
  address: BUYER as string | undefined,
  configured: true,
  order: undefined as OrderView | undefined,
  orderLoading: false,
  orderError: false,
  requested: undefined as bigint | undefined,
}

vi.mock('wagmi', () => ({ useAccount: () => ({ address: state.address, isConnected: true }) }))
vi.mock('@/lib/config', () => ({ isConfigured: () => state.configured }))
vi.mock('@/hooks/useOrders', () => ({
  useOrder: (id: bigint | undefined) => {
    state.requested = id
    return { data: state.order, isLoading: state.orderLoading, isError: state.orderError }
  },
}))
vi.mock('@/hooks/useAds', () => ({
  useAd: () => ({
    data: { id: 1n, maker: SELLER, token: '0x00000000000000000000000000000000000000c1', paymentMethod: keccak256(toBytes('NEQUI')), price: 4000_000000n } as unknown as AdView,
    isLoading: false,
    isError: false,
  }),
}))
vi.mock('@/hooks/useTokenInfo', () => ({ useTokenInfo: () => ({ symbol: 'USDT', decimals: 6 }) }))
vi.mock('./OrderActions', () => ({ OrderActions: () => <div>acciones</div> }))
vi.mock('./PaymentDetailsPanel', () => ({
  PaymentDetailsPanel: ({ orderId, role }: { orderId: bigint; role: string }) => (
    <div>panel-pago {orderId.toString()} {role}</div>
  ),
}))

import { OrderDetail, parseOrderId } from './OrderDetail'

function mk(over: Partial<OrderView> = {}): OrderView {
  return {
    id: 7n, adId: 1n, buyer: BUYER, amount: 100_000000n, state: 'WAITING_PAYMENT',
    payDeadline: BigInt(Math.floor(Date.now() / 1000) + 600), confirmDeadline: 0n, disputeStart: 0n, ...over,
  }
}

beforeEach(() => {
  state.address = BUYER
  state.configured = true
  state.order = mk()
  state.orderLoading = false
  state.orderError = false
})

describe('parseOrderId', () => {
  it('acepta enteros y rechaza basura', () => {
    expect(parseOrderId('12')).toBe(12n)
    for (const bad of ['', 'abc', '-1', '1.5', '01', '1e3', '0x10', ' 1']) expect(parseOrderId(bad)).toBeUndefined()
    expect(parseOrderId('9'.repeat(80))).toBeUndefined()
  })
})

describe('OrderDetail', () => {
  it('id inválido muestra Orden no encontrada y no consulta', () => {
    render(<OrderDetail rawId="abc" />)
    expect(screen.getByText('Orden no encontrada')).toBeInTheDocument()
    expect(state.requested).toBeUndefined()
  })

  it('orden inexistente (NONE) muestra Orden no encontrada', () => {
    state.order = mk({ state: 'NONE' })
    render(<OrderDetail rawId="99" />)
    expect(screen.getByText('Orden no encontrada')).toBeInTheDocument()
  })

  it('comprador en espera de pago ve rol, fee, neto, total COP y placeholder', () => {
    render(<OrderDetail rawId="7" />)
    expect(screen.getByText('Comprador', { selector: 'span' })).toBeInTheDocument()
    expect(screen.getByText('Esperando pago')).toBeInTheDocument()
    expect(screen.getByText('1 USDT')).toBeInTheDocument()
    expect(screen.getByText('99 USDT')).toBeInTheDocument()
    expect(screen.getByText('$ 400.000 COP')).toBeInTheDocument()
    expect(screen.getByText('Nequi')).toBeInTheDocument()
    expect(screen.getByText('panel-pago 7 Comprador')).toBeInTheDocument()
    expect(screen.queryByText(/se mostrarán al activar/)).toBeNull()
    expect(screen.getByText('acciones')).toBeInTheDocument()
  })

  it('espectador no ve datos de pago', () => {
    state.address = '0x00000000000000000000000000000000000000c9'
    render(<OrderDetail rawId="7" />)
    expect(screen.getByText('Espectador')).toBeInTheDocument()
    expect(screen.queryByText(/panel-pago/)).toBeNull()
  })

  it('el vendedor y el comprador en PAID/DISPUTED ven el panel; en estados terminales no', () => {
    state.address = SELLER
    state.order = mk({ state: 'PAID' })
    const { unmount } = render(<OrderDetail rawId="7" />)
    expect(screen.getByText('panel-pago 7 Vendedor')).toBeInTheDocument()
    unmount()
    state.address = BUYER
    state.order = mk({ state: 'DISPUTED' })
    const r2 = render(<OrderDetail rawId="7" />)
    expect(screen.getByText('panel-pago 7 Comprador')).toBeInTheDocument()
    r2.unmount()
    state.order = mk({ state: 'RELEASED' })
    render(<OrderDetail rawId="7" />)
    expect(screen.queryByText(/panel-pago/)).toBeNull()
  })

  it('DISPUTED enlaza a /disputas', () => {
    state.order = mk({ state: 'DISPUTED' })
    render(<OrderDetail rawId="7" />)
    expect(screen.getByRole('link', { name: /ir a disputas/i })).toHaveAttribute('href', '/disputas')
  })

  it('estado terminal se muestra claro', () => {
    state.order = mk({ state: 'RELEASED' })
    render(<OrderDetail rawId="7" />)
    expect(screen.getAllByText('Liberada').length).toBeGreaterThan(0)
  })

  describe('avisos del plazo de pago', () => {
    const DEADLINE = 1_800_000_000
    const WARN = /Quedan menos de 5 minutos: si tu transacción se confirma después del plazo, fallará/
    const EXPIRED = /El plazo venció\. Si ya pagaste, contacta al vendedor y revisa que tu pago llegó; esta orden solo puede expirar\./

    it('a menos de 5 minutos del plazo el comprador ve la advertencia', () => {
      state.order = mk({ payDeadline: BigInt(DEADLINE) })
      render(<OrderDetail rawId="7" now={DEADLINE - 299} />)
      expect(screen.getByText(WARN)).toBeInTheDocument()
      expect(screen.queryByText(EXPIRED)).toBeNull()
    })

    it('con 5 minutos o más no hay aviso', () => {
      state.order = mk({ payDeadline: BigInt(DEADLINE) })
      render(<OrderDetail rawId="7" now={DEADLINE - 300} />)
      expect(screen.queryByText(WARN)).toBeNull()
      expect(screen.queryByText(EXPIRED)).toBeNull()
    })

    it('vencido el plazo el comprador ve el mensaje de contactar al vendedor', () => {
      state.order = mk({ payDeadline: BigInt(DEADLINE) })
      render(<OrderDetail rawId="7" now={DEADLINE + 1} />)
      expect(screen.getByText(EXPIRED)).toBeInTheDocument()
      expect(screen.queryByText(WARN)).toBeNull()
    })

    it('el vendedor y los estados distintos de WAITING_PAYMENT no ven los avisos', () => {
      state.address = SELLER
      state.order = mk({ payDeadline: BigInt(DEADLINE) })
      const { unmount } = render(<OrderDetail rawId="7" now={DEADLINE - 10} />)
      expect(screen.queryByText(WARN)).toBeNull()
      unmount()
      state.address = BUYER
      state.order = mk({ state: 'PAID', payDeadline: BigInt(DEADLINE) })
      render(<OrderDetail rawId="7" now={DEADLINE + 100} />)
      expect(screen.queryByText(EXPIRED)).toBeNull()
    })
  })
})
