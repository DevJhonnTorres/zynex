import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'

vi.mock('@rainbow-me/rainbowkit', () => ({
  ConnectButton: () => <button>Conectar billetera</button>,
}))
vi.mock('next/navigation', () => ({ usePathname: () => '/' }))

import { Navbar } from './Navbar'

describe('Navbar móvil', () => {
  it('el panel cerrado es inert y abierto no lo es', () => {
    const { container } = render(<Navbar />)
    const panel = container.querySelector('#mobile-menu') as HTMLElement
    expect(panel).toHaveAttribute('aria-hidden', 'true')
    expect(panel).toHaveAttribute('inert')
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menú' }))
    expect(panel).toHaveAttribute('aria-hidden', 'false')
    expect(panel).not.toHaveAttribute('inert')
    expect(panel.querySelector('button')).toHaveTextContent('Conectar billetera')
  })
})
