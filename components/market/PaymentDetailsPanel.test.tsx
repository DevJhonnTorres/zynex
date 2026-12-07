import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { keccak256, toBytes } from 'viem'

const session = { signedIn: false, status: 'signed-out' as string }
const q = { data: undefined as unknown, isLoading: false, error: undefined as string | undefined, missing: false, enabled: undefined as boolean | undefined, id: undefined as bigint | undefined }

vi.mock('@/hooks/useSession', () => ({ useSession: () => session }))
vi.mock('@/hooks/usePaymentDetails', () => ({
  useOrderPaymentDetails: (id: bigint, enabled: boolean) => {
    q.enabled = enabled
    q.id = id
    return { data: q.data, isLoading: q.isLoading, error: q.error, missing: q.missing }
  },
}))
vi.mock('@/components/auth/SignInButton', () => ({ SignInButton: () => <button>mock-signin</button> }))

import { PaymentDetailsPanel } from './PaymentDetailsPanel'

beforeEach(() => {
  session.signedIn = true
  session.status = 'signed-in'
  Object.assign(q, { data: undefined, isLoading: false, error: undefined, missing: false, enabled: undefined, id: undefined })
})

describe('PaymentDetailsPanel', () => {
  it('sin sesión: invita a iniciar sesión y NO consulta', () => {
    session.signedIn = false
    session.status = 'signed-out'
    render(<PaymentDetailsPanel orderId={7n} role="Comprador" />)
    expect(screen.getByText('Inicia sesión para ver los datos de pago')).toBeInTheDocument()
    expect(screen.getByText('mock-signin')).toBeInTheDocument()
    expect(q.enabled).toBe(false)
  })

  it('comprador con sesión ve método, titular, número y la advertencia', () => {
    q.data = { metodo: keccak256(toBytes('NEQUI')), titular: 'Vendedor Uno', numero: '3001234567' }
    render(<PaymentDetailsPanel orderId={7n} role="Comprador" />)
    expect(q.enabled).toBe(true)
    expect(q.id).toBe(7n)
    expect(screen.getByText('Datos de pago del vendedor')).toBeInTheDocument()
    expect(screen.getByText('Nequi')).toBeInTheDocument()
    expect(screen.getByText('Vendedor Uno')).toBeInTheDocument()
    expect(screen.getByText('3001234567')).toBeInTheDocument()
    expect(screen.getByText('Verifica que el titular coincida antes de pagar')).toBeInTheDocument()
  })

  it('vendedor ve sus propios datos guardados, sin la advertencia de pagar', () => {
    q.data = { metodo: keccak256(toBytes('NEQUI')), titular: 'Yo', numero: '3001234567' }
    render(<PaymentDetailsPanel orderId={7n} role="Vendedor" />)
    expect(screen.getByText('Tus datos de pago')).toBeInTheDocument()
    expect(screen.getByText('Yo')).toBeInTheDocument()
    expect(screen.queryByText(/antes de pagar/)).toBeNull()
  })

  it('cargando', () => {
    q.isLoading = true
    render(<PaymentDetailsPanel orderId={7n} role="Comprador" />)
    expect(screen.getByText(/cargando los datos de pago/i)).toBeInTheDocument()
  })

  it('error (403/404/etc.) se muestra claro', () => {
    q.error = 'No tienes acceso a los datos de pago de esta orden'
    render(<PaymentDetailsPanel orderId={7n} role="Comprador" />)
    expect(screen.getByText('No tienes acceso a los datos de pago de esta orden')).toBeInTheDocument()
    expect(screen.queryByText('Verifica que el titular coincida antes de pagar')).toBeNull()
  })

  it('sesión iniciada pero sin respuesta de datos (null) -> mensaje de pendiente', () => {
    q.data = null
    render(<PaymentDetailsPanel orderId={7n} role="Vendedor" />)
    expect(screen.getByText(/aún no has guardado tus datos de pago/i)).toBeInTheDocument()
  })

  it('vendedor sin datos (404) ve su propio mensaje con enlace a Mis datos de pago, no el del comprador', () => {
    q.error = 'El vendedor aún no ha guardado sus datos de pago'
    q.missing = true
    render(<PaymentDetailsPanel orderId={7n} role="Vendedor" />)
    expect(screen.getByText(/aún no has guardado tus datos de pago/i)).toBeInTheDocument()
    expect(screen.queryByText(/el vendedor aún no ha guardado/i)).toBeNull()
    expect(screen.getByRole('link', { name: /mis datos de pago/i })).toHaveAttribute('href', '/mis-ads')
  })

  it('comprador sin datos del vendedor (404) ve el mensaje orientado al comprador', () => {
    q.error = 'El vendedor aún no ha guardado sus datos de pago'
    q.missing = true
    render(<PaymentDetailsPanel orderId={7n} role="Comprador" />)
    expect(screen.getByText('El vendedor aún no ha guardado sus datos de pago')).toBeInTheDocument()
    expect(screen.queryByText(/aún no has guardado/i)).toBeNull()
  })

  it('comprador: método guardado distinto al del anuncio muestra advertencia visible', () => {
    q.data = { metodo: keccak256(toBytes('BANCOLOMBIA')), titular: 'V', numero: '3001234567' }
    render(<PaymentDetailsPanel orderId={7n} role="Comprador" adPaymentMethod={keccak256(toBytes('NEQUI'))} />)
    expect(screen.getByRole('alert')).toHaveTextContent(/El vendedor guardó un método distinto al del anuncio/)
    expect(screen.getByRole('alert')).toHaveTextContent(/Bancolombia/)
    expect(screen.getByRole('alert')).toHaveTextContent(/Nequi/)
  })

  it('mismo método (aunque difiera la capitalización) no advierte', () => {
    q.data = { metodo: keccak256(toBytes('NEQUI')).toLowerCase(), titular: 'V', numero: '3001234567' }
    render(<PaymentDetailsPanel orderId={7n} role="Comprador" adPaymentMethod={keccak256(toBytes('NEQUI')).toUpperCase().replace('0X', '0x')} />)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('vendedor: desajuste de método también se advierte', () => {
    q.data = { metodo: keccak256(toBytes('DAVIPLATA')), titular: 'Yo', numero: '3001234567' }
    render(<PaymentDetailsPanel orderId={7n} role="Vendedor" adPaymentMethod={keccak256(toBytes('NEQUI'))} />)
    expect(screen.getByRole('alert')).toHaveTextContent(/Tus datos guardados son de Daviplata/)
  })
})
