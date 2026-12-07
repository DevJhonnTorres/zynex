import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'

vi.mock('next/font/local', () => ({ default: () => ({ variable: 'f-mono' }) }))
vi.mock('next/font/google', () => ({
  Space_Grotesk: () => ({ variable: 'f-sg' }),
  Inter: () => ({ variable: 'f-in' }),
}))
vi.mock('@/components/providers/Web3Provider', () => ({
  Web3Provider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))
vi.mock('@/components/ui/Navbar', () => ({ Navbar: () => <nav>mock-navbar</nav> }))
vi.mock('@/components/ui/Footer', () => ({ Footer: () => <footer>mock-footer</footer> }))
vi.mock('@/app/globals.css', () => ({}))

import { TestnetBanner } from './TestnetBanner'
import RootLayout from '@/app/layout'

const TEXT =
  'Red de pruebas (Base Sepolia): los tokens no tienen valor real. No envíes pesos reales por tokens de prueba.'

describe('TestnetBanner', () => {
  it('muestra el aviso y no tiene botón de cerrar', () => {
    render(<TestnetBanner />)
    expect(screen.getByRole('note')).toHaveTextContent(TEXT)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('el layout lo renderiza antes de la barra de navegación', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<RootLayout><p>contenido</p></RootLayout>, { container: document })
    const note = screen.getByRole('note')
    expect(note).toHaveTextContent(TEXT)
    const nav = screen.getByText('mock-navbar')
    expect(note.compareDocumentPosition(nav) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getAllByRole('main')).toHaveLength(1)
  })
})
