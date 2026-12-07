import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { stringToHex } from 'viem'
import { PAYMENT_METHODS } from '@/lib/payment-methods'

const TOKEN = '0x00000000000000000000000000000000000000c1'
const state = {
  address: '0x00000000000000000000000000000000000000b1' as string | undefined,
  wrongNetwork: false,
  configured: true,
  allowed: [TOKEN] as string[],
  position: { balance: 1000_000000n, allowance: 0n } as { balance: bigint; allowance: bigint } | undefined,
  createAd: vi.fn(),
  approve: vi.fn(),
  signedIn: true,
  details: { metodo: PAYMENT_METHODS[0].id, titular: 'Ana', numero: '3001234567' } as { metodo: string; titular: string; numero: string } | null,
  detailsError: undefined as string | undefined,
}

vi.mock('wagmi', () => ({
  useAccount: () => ({ address: state.address, isConnected: Boolean(state.address) }),
}))
vi.mock('@/lib/config', () => ({
  isConfigured: () => state.configured,
}))
vi.mock('@/hooks/useMarketWrite', () => ({
  useMarketWrite: () => ({
    createAd: state.createAd,
    approve: state.approve,
    wrongNetwork: state.wrongNetwork,
    pending: false,
  }),
}))
vi.mock('@/hooks/useAllowedTokens', () => ({
  useAllowedTokens: () => ({ data: state.allowed, isLoading: false, isError: false }),
}))
vi.mock('@/hooks/useTokenInfo', () => ({
  useTokenInfo: () => ({ symbol: 'USDT', decimals: 6 }),
}))
vi.mock('@/hooks/useSession', () => ({ useSession: () => ({ signedIn: state.signedIn }) }))
vi.mock('@/hooks/usePaymentDetails', () => ({
  useMyPaymentDetails: () => ({ data: state.details, isLoading: false, error: state.detailsError }),
}))
vi.mock('@/components/auth/SignInButton', () => ({ SignInButton: () => <button>mock-signin</button> }))
vi.mock('@/hooks/useTokenPosition', () => ({
  useTokenPosition: () => ({ data: state.position }),
}))

import { CreateAdForm } from './CreateAdForm'

function fill(o: { token?: string; qty?: string; price?: string; window?: string; unit?: string } = {}) {
  const v = { token: TOKEN, qty: '100', price: '4000', window: '30', unit: 'minutos', ...o }
  fireEvent.change(screen.getByLabelText(/^token$/i), { target: { value: v.token } })
  fireEvent.change(screen.getByLabelText(/cantidad/i), { target: { value: v.qty } })
  fireEvent.change(screen.getByLabelText(/precio/i), { target: { value: v.price } })
  fireEvent.change(screen.getByLabelText(/unidad/i), { target: { value: v.unit } })
  fireEvent.change(screen.getByLabelText(/ventana de pago/i), { target: { value: v.window } })
}
const publish = () => screen.getByRole('button', { name: /^publicar/i })
const approveBtn = () => screen.queryByRole('button', { name: /^aprobar/i })

beforeEach(() => {
  state.address = '0x00000000000000000000000000000000000000b1'
  state.wrongNetwork = false
  state.configured = true
  state.signedIn = true
  state.details = { metodo: PAYMENT_METHODS[0].id, titular: 'Ana', numero: '3001234567' }
  state.detailsError = undefined
  state.allowed = [TOKEN]
  state.position = { balance: 1000_000000n, allowance: 1000_000000n }
  state.createAd = vi.fn().mockResolvedValue({ ok: true, hash: '0x1' })
  state.approve = vi.fn().mockResolvedValue({ ok: true, hash: '0x2' })
})

describe('CreateAdForm', () => {
  it('formulario válido con allowance suficiente envía createAd con los valores exactos', async () => {
    render(<CreateAdForm />)
    fill()
    expect(approveBtn()).not.toBeInTheDocument()
    expect(publish()).toBeEnabled()
    fireEvent.click(publish())
    await waitFor(() => expect(state.createAd).toHaveBeenCalledTimes(1))
    expect(state.createAd).toHaveBeenCalledWith(
      TOKEN,
      100_000000n,
      stringToHex('COP', { size: 3 }),
      4000_000000n,
      PAYMENT_METHODS[0].id,
      1800,
    )
    expect(await screen.findByRole('link', { name: /mis anuncios/i })).toHaveAttribute('href', '/mis-ads')
  })

  it('exige un token permitido seleccionado', () => {
    render(<CreateAdForm />)
    fill({ token: '' })
    expect(publish()).toBeDisabled()
    fireEvent.click(publish())
    expect(state.createAd).not.toHaveBeenCalled()
  })

  it('sin tokens permitidos avisa y no deja publicar', () => {
    state.allowed = []
    render(<CreateAdForm />)
    expect(screen.getByText(/no hay tokens permitidos/i)).toBeInTheDocument()
    expect(publish()).toBeDisabled()
  })

  it('cantidad cero o vacía bloquea', () => {
    render(<CreateAdForm />)
    fill({ qty: '0' })
    expect(screen.getByText(/cantidad mayor a cero/i)).toBeInTheDocument()
    expect(publish()).toBeDisabled()
    fill({ qty: '' })
    expect(publish()).toBeDisabled()
  })

  it('más decimales que el token bloquea sin redondear', () => {
    render(<CreateAdForm />)
    fill({ qty: '1.0000001' })
    expect(screen.getByText('Máximo 6 decimales')).toBeInTheDocument()
    expect(publish()).toBeDisabled()
  })

  it('precio cero, vacío o con más de 6 decimales bloquea', () => {
    render(<CreateAdForm />)
    fill({ price: '0' })
    expect(screen.getByText(/precio mayor a cero/i)).toBeInTheDocument()
    expect(publish()).toBeDisabled()
    fill({ price: '' })
    expect(publish()).toBeDisabled()
    fill({ price: '1.0000001' })
    expect(screen.getByText('Máximo 6 decimales')).toBeInTheDocument()
    expect(publish()).toBeDisabled()
  })

  it('precio con 6 decimales se escala por 1e6 sin redondeo', async () => {
    render(<CreateAdForm />)
    fill({ price: '3999.123456' })
    fireEvent.click(publish())
    await waitFor(() => expect(state.createAd).toHaveBeenCalled())
    expect(state.createAd.mock.calls[0][3]).toBe(3999_123456n)
  })

  it('ventana: bordes exactos 10 min y 48 h válidos; 9 min y 49 h no', async () => {
    render(<CreateAdForm />)
    fill({ window: '10', unit: 'minutos' })
    expect(publish()).toBeEnabled()
    fill({ window: '9', unit: 'minutos' })
    expect(publish()).toBeDisabled()
    expect(screen.getByText(/entre 10 minutos y 48 horas/i)).toBeInTheDocument()
    fill({ window: '48', unit: 'horas' })
    expect(publish()).toBeEnabled()
    fill({ window: '49', unit: 'horas' })
    expect(publish()).toBeDisabled()
    fill({ window: '2880', unit: 'minutos' })
    expect(publish()).toBeEnabled()
    fill({ window: '2881', unit: 'minutos' })
    expect(publish()).toBeDisabled()
    fill({ window: '0', unit: 'horas' })
    expect(publish()).toBeDisabled()
    fill({ window: '1.5', unit: 'horas' })
    expect(publish()).toBeDisabled()
  })

  it('envía la ventana en segundos (48 h = 172800, 10 min = 600)', async () => {
    render(<CreateAdForm />)
    fill({ window: '48', unit: 'horas' })
    fireEvent.click(publish())
    await waitFor(() => expect(state.createAd).toHaveBeenCalled())
    expect(state.createAd.mock.calls[0][5]).toBe(172800)
  })

  it('cantidad mayor al saldo bloquea', () => {
    state.position = { balance: 50_000000n, allowance: 1000_000000n }
    render(<CreateAdForm />)
    fill({ qty: '50.000001' })
    expect(screen.getByText(/saldo insuficiente/i)).toBeInTheDocument()
    expect(publish()).toBeDisabled()
    fill({ qty: '50' })
    expect(publish()).toBeEnabled()
  })

  it('muestra el saldo y la aprobación actual del token', () => {
    state.position = { balance: 1234_500000n, allowance: 10_000000n }
    render(<CreateAdForm />)
    fill()
    expect(screen.getByText(/saldo.*1234\.5 USDT/i)).toBeInTheDocument()
    expect(screen.getByText(/aprobado.*10 USDT/i)).toBeInTheDocument()
  })

  it('allowance menor que la cantidad: muestra Aprobar antes de Publicar y no envía createAd', async () => {
    state.position = { balance: 1000_000000n, allowance: 99_999999n }
    render(<CreateAdForm />)
    fill({ qty: '100' })
    const a = approveBtn()
    expect(a).toBeInTheDocument()
    expect(a).toBeEnabled()
    expect(publish()).toBeDisabled()
    // Aprobar viene antes de Publicar en el DOM
    expect(a!.compareDocumentPosition(publish()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.click(publish())
    fireEvent.submit(publish().closest('form')!)
    expect(state.createAd).not.toHaveBeenCalled()
  })

  it('aprueba exactamente la cantidad, nunca ilimitado', async () => {
    state.position = { balance: 1000_000000n, allowance: 0n }
    render(<CreateAdForm />)
    fill({ qty: '123.456789' })
    fireEvent.click(approveBtn()!)
    await waitFor(() => expect(state.approve).toHaveBeenCalledTimes(1))
    expect(state.approve).toHaveBeenCalledWith(TOKEN, 123_456789n)
    expect(state.createAd).not.toHaveBeenCalled()
  })

  it('aprobar con cantidad inválida o mayor al saldo no envía nada', () => {
    state.position = { balance: 50_000000n, allowance: 0n }
    render(<CreateAdForm />)
    fill({ qty: '100' })
    expect(approveBtn()).toBeDisabled()
    fireEvent.click(approveBtn()!)
    expect(state.approve).not.toHaveBeenCalled()
  })

  it('con la allowance cargando (desconocida) no permite aprobar ni publicar', () => {
    state.position = undefined
    render(<CreateAdForm />)
    fill()
    expect(publish()).toBeDisabled()
    expect(approveBtn()).not.toBeInTheDocument()
  })

  it('error de approve se muestra y no se publica', async () => {
    state.position = { balance: 1000_000000n, allowance: 0n }
    state.approve = vi.fn().mockResolvedValue({ ok: false, error: 'Rechazaste la transacción en tu wallet' })
    render(<CreateAdForm />)
    fill()
    fireEvent.click(approveBtn()!)
    expect(await screen.findByText('Rechazaste la transacción en tu wallet')).toBeInTheDocument()
    expect(state.createAd).not.toHaveBeenCalled()
  })

  it('red equivocada deshabilita con el aviso', () => {
    state.wrongNetwork = true
    render(<CreateAdForm />)
    fill()
    expect(screen.getByText('Cambia a Base Sepolia')).toBeInTheDocument()
    expect(publish()).toBeDisabled()
  })

  it('wallet desconectada deshabilita con el aviso', () => {
    state.address = undefined
    render(<CreateAdForm />)
    fill()
    expect(screen.getByText('Conecta tu wallet')).toBeInTheDocument()
    expect(publish()).toBeDisabled()
  })

  it('no configurado muestra el aviso y ningún formulario', () => {
    state.configured = false
    render(<CreateAdForm />)
    expect(screen.getByText(/aún no está configurada/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^publicar/i })).not.toBeInTheDocument()
  })

  it('error de createAd se muestra y no marca como publicado', async () => {
    state.createAd = vi.fn().mockResolvedValue({ ok: false, error: 'Este token no está permitido' })
    render(<CreateAdForm />)
    fill()
    fireEvent.click(publish())
    expect(await screen.findByText('Este token no está permitido')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /mis anuncios/i })).not.toBeInTheDocument()
  })

  describe('precio: separador de miles y confirmación', () => {
    const HINT = 'Escribe el precio sin separador de miles, p. ej. 4000'

    it('"4.000" y "1.250.000" son inválidos y bloquean Aprobar y Publicar', () => {
      state.position = { balance: 1000_000000n, allowance: 0n }
      render(<CreateAdForm />)
      for (const p of ['4.000', '1.250.000']) {
        fill({ price: p })
        expect(screen.getByText(HINT)).toBeInTheDocument()
        expect(publish()).toBeDisabled()
        expect(approveBtn()).toBeDisabled()
      }
    })

    it('"4000", "4,25", "4.5" y "4.25" son válidos', () => {
      render(<CreateAdForm />)
      for (const p of ['4000', '4,25', '4.5', '4.25']) {
        fill({ price: p })
        expect(screen.queryByText(HINT)).not.toBeInTheDocument()
        expect(publish()).toBeEnabled()
      }
      fill({ price: '4.250' })
      expect(screen.getByText(HINT)).toBeInTheDocument()
    })

    it('precio inválido por miles bloquea Aprobar aunque lo demás sea válido', () => {
      state.position = { balance: 1000_000000n, allowance: 0n }
      render(<CreateAdForm />)
      fill({ price: '4.000' })
      fireEvent.click(approveBtn()!)
      expect(state.approve).not.toHaveBeenCalled()
    })

    it('muestra la lectura con el total esperado: 10 USDT a 4000 = $40.000 COP', () => {
      render(<CreateAdForm />)
      fill({ qty: '10', price: '4000' })
      expect(
        screen.getByText('Venderás 10 USDT a $4.000 COP por USDT = $40.000 COP en total'),
      ).toBeInTheDocument()
    })

    it('la lectura no aparece con precio vacío o inválido', () => {
      render(<CreateAdForm />)
      fill({ qty: '10', price: '' })
      expect(screen.queryByText(/venderás/i)).not.toBeInTheDocument()
      fill({ qty: '10', price: '4.000' })
      expect(screen.queryByText(/venderás/i)).not.toBeInTheDocument()
      fill({ qty: '', price: '4000' })
      expect(screen.queryByText(/venderás/i)).not.toBeInTheDocument()
    })
  })

  describe('datos de pago', () => {
    it('con sesión y datos del mismo método permite publicar', () => {
      render(<CreateAdForm />)
      fill()
      expect(publish()).toBeEnabled()
      expect(screen.queryByText(/no tienes datos de pago/i)).toBeNull()
    })

    it('con sesión pero sin datos guardados: avisa, enlaza a Mis datos de pago y BLOQUEA publicar y aprobar', () => {
      state.details = null
      state.position = { balance: 1000_000000n, allowance: 0n }
      render(<CreateAdForm />)
      fill()
      expect(screen.getByText(/no tienes datos de pago guardados/i)).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Mis datos de pago' })).toHaveAttribute('href', '/mis-ads')
      expect(publish()).toBeDisabled()
      expect(approveBtn()).toBeDisabled()
      fireEvent.click(publish())
      expect(state.createAd).not.toHaveBeenCalled()
    })

    it('método guardado distinto al seleccionado: avisa y bloquea; al igualarlo se desbloquea', () => {
      state.details = { metodo: PAYMENT_METHODS[1].id, titular: 'Ana', numero: '3001234567' }
      render(<CreateAdForm />)
      fill()
      expect(screen.getByText(/guardados son de Bancolombia, pero este anuncio usa Nequi/)).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Mis datos de pago' })).toHaveAttribute('href', '/mis-ads')
      expect(publish()).toBeDisabled()
      fireEvent.change(screen.getByLabelText(/método de pago/i), { target: { value: PAYMENT_METHODS[1].id } })
      expect(screen.queryByText(/guardados son de/)).toBeNull()
      expect(publish()).toBeEnabled()
    })

    it('sin sesión: avisa que debe iniciar sesión, muestra el botón y BLOQUEA publicar', () => {
      state.signedIn = false
      state.details = null
      render(<CreateAdForm />)
      fill()
      expect(screen.getByText(/debes iniciar sesión y guardar tus datos de pago/i)).toBeInTheDocument()
      expect(screen.getByText('mock-signin')).toBeInTheDocument()
      expect(publish()).toBeDisabled()
    })

    it('error al cargar los datos de pago bloquea y lo muestra', () => {
      state.details = null
      state.detailsError = 'Datos de pago no configurados'
      render(<CreateAdForm />)
      fill()
      expect(screen.getByText('Datos de pago no configurados')).toBeInTheDocument()
      expect(publish()).toBeDisabled()
    })
  })
})
