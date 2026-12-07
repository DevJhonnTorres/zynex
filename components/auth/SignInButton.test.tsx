import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const state = {
  status: 'signed-out' as 'loading' | 'signed-out' | 'signed-in' | 'unconfigured',
  signedIn: false,
  sessionAddress: undefined as string | undefined,
  account: '0x00000000000000000000000000000000000000b1' as string | undefined,
  isConnected: true,
  wrongNetwork: false,
  pending: false,
  signIn: vi.fn(),
  signOut: vi.fn(),
}
vi.mock('@/hooks/useSession', () => ({ useSession: () => state }))

import { SignInButton } from './SignInButton'

beforeEach(() => {
  Object.assign(state, {
    status: 'signed-out', signedIn: false, sessionAddress: undefined,
    account: '0x00000000000000000000000000000000000000b1',
    isConnected: true, wrongNetwork: false, pending: false,
    signIn: vi.fn().mockResolvedValue({ ok: true }),
    signOut: vi.fn().mockResolvedValue(undefined),
  })
})

describe('SignInButton', () => {
  it('sin sesión muestra el botón y lo ejecuta', async () => {
    render(<SignInButton />)
    fireEvent.click(screen.getByRole('button', { name: /iniciar sesión con tu wallet/i }))
    await waitFor(() => expect(state.signIn).toHaveBeenCalledTimes(1))
  })

  it('error de firma se muestra', async () => {
    state.signIn = vi.fn().mockResolvedValue({ ok: false, error: 'Firma cancelada' })
    render(<SignInButton />)
    fireEvent.click(screen.getByRole('button', { name: /iniciar sesión con tu wallet/i }))
    expect(await screen.findByText('Firma cancelada')).toBeInTheDocument()
  })

  it('con sesión muestra la dirección corta y cierra sesión', async () => {
    state.status = 'signed-in'
    state.signedIn = true
    state.sessionAddress = '0x00000000000000000000000000000000000000b1'
    render(<SignInButton />)
    expect(screen.getByText('0x0000…00b1')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /cerrar sesión/i }))
    await waitFor(() => expect(state.signOut).toHaveBeenCalledTimes(1))
  })

  it('wallet desconectada: aviso y sin botón de firma', () => {
    state.isConnected = false
    state.account = undefined
    render(<SignInButton />)
    expect(screen.getByText(/conecta tu wallet/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /iniciar sesión/i })).toBeNull()
  })

  it('red equivocada: aviso y sin botón de firma', () => {
    state.wrongNetwork = true
    render(<SignInButton />)
    expect(screen.getByText('Cambia a Base Sepolia')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /iniciar sesión/i })).toBeNull()
  })

  it('503 -> Inicio de sesión no configurado', () => {
    state.status = 'unconfigured'
    render(<SignInButton />)
    expect(screen.getByText('Inicio de sesión no configurado')).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })
})
