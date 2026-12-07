import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { PAYMENT_METHODS } from '@/lib/payment-methods'

const session = { signedIn: false, sessionAddress: '0x00000000000000000000000000000000000000a1' as string | undefined }
const mine = { data: undefined as unknown, isLoading: false, error: undefined as string | undefined }
const save = vi.fn()

vi.mock('@/hooks/useSession', () => ({ useSession: () => session }))
vi.mock('@/hooks/usePaymentDetails', () => ({
  useMyPaymentDetails: () => mine,
  useSavePaymentDetails: () => ({ save, pending: false }),
}))
vi.mock('@/components/auth/SignInButton', () => ({ SignInButton: () => <button>mock-signin</button> }))

import { PaymentDetailsForm } from './PaymentDetailsForm'

beforeEach(() => {
  session.signedIn = true
  session.sessionAddress = '0x00000000000000000000000000000000000000a1'
  Object.assign(mine, { data: null, isLoading: false, error: undefined })
  save.mockReset().mockResolvedValue({ ok: true })
})

describe('PaymentDetailsForm', () => {
  it('sin sesión no muestra el formulario', () => {
    session.signedIn = false
    render(<PaymentDetailsForm />)
    expect(screen.getByText('mock-signin')).toBeInTheDocument()
    expect(screen.queryByLabelText('Titular')).toBeNull()
  })

  it('con sesión guarda método, titular y número', async () => {
    render(<PaymentDetailsForm />)
    expect(screen.getByRole('heading', { name: 'Mis datos de pago' })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Método de pago'), { target: { value: PAYMENT_METHODS[1].id } })
    fireEvent.change(screen.getByLabelText('Titular'), { target: { value: ' Ana Pérez ' } })
    fireEvent.change(screen.getByLabelText('Número'), { target: { value: '3001234567' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith({ metodo: PAYMENT_METHODS[1].id, titular: 'Ana Pérez', numero: '3001234567' }),
    )
    expect(await screen.findByText('Datos guardados')).toBeInTheDocument()
  })

  it('precarga lo guardado', () => {
    mine.data = { metodo: PAYMENT_METHODS[2].id, titular: 'Luis', numero: '3112223344' }
    render(<PaymentDetailsForm />)
    expect(screen.getByLabelText('Titular')).toHaveValue('Luis')
    expect(screen.getByLabelText('Número')).toHaveValue('3112223344')
    expect(screen.getByLabelText('Método de pago')).toHaveValue(PAYMENT_METHODS[2].id)
  })

  it('muestra el error del servidor', async () => {
    save.mockResolvedValue({ ok: false, error: 'el titular debe tener entre 2 y 80 caracteres' })
    render(<PaymentDetailsForm />)
    fireEvent.change(screen.getByLabelText('Titular'), { target: { value: 'A' } })
    fireEvent.change(screen.getByLabelText('Número'), { target: { value: '3001234567' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('el titular debe tener entre 2 y 80 caracteres')).toBeInTheDocument()
  })

  it('cambiar de cuenta sin datos guardados no arrastra los datos de la anterior', () => {
    mine.data = { metodo: PAYMENT_METHODS[2].id, titular: 'Cuenta A', numero: '3112223344' }
    const { rerender } = render(<PaymentDetailsForm />)
    expect(screen.getByLabelText('Titular')).toHaveValue('Cuenta A')
    // Cierra sesión y entra B (sin datos) con el componente montado.
    session.signedIn = false
    session.sessionAddress = undefined
    rerender(<PaymentDetailsForm />)
    session.signedIn = true
    session.sessionAddress = '0x00000000000000000000000000000000000000b2'
    mine.data = null
    rerender(<PaymentDetailsForm />)
    expect(screen.getByLabelText('Titular')).toHaveValue('')
    expect(screen.getByLabelText('Número')).toHaveValue('')
  })

  it('cambio directo de cuenta A -> B (sin pasar por logout) también limpia los campos', () => {
    mine.data = { metodo: PAYMENT_METHODS[2].id, titular: 'Cuenta A', numero: '3112223344' }
    const { rerender } = render(<PaymentDetailsForm />)
    session.sessionAddress = '0x00000000000000000000000000000000000000b2'
    mine.data = null
    rerender(<PaymentDetailsForm />)
    expect(screen.getByLabelText('Titular')).toHaveValue('')
    expect(screen.getByLabelText('Número')).toHaveValue('')
  })
})
