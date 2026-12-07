import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'

vi.mock('@rainbow-me/rainbowkit', () => ({
  ConnectButton: () => <button>Conectar billetera</button>,
}))
const nav = { path: '/' }
vi.mock('next/navigation', () => ({ usePathname: () => nav.path }))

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

  it('incluye el enlace Disputas en el menú de escritorio y en el móvil', () => {
    const { container } = render(<Navbar />)
    for (const sel of ['nav[aria-label="Principal"]', 'nav[aria-label="Móvil"]']) {
      const link = container.querySelector(`${sel} a[href="/disputas"]`)
      expect(link).not.toBeNull()
      expect(link).toHaveTextContent('Disputas')
    }
  })

  it('marca Disputas como activo en /disputas y no marca Órdenes', () => {
    nav.path = '/disputas'
    const { container } = render(<Navbar />)
    const desktop = (h: string) => container.querySelector(`nav[aria-label="Principal"] a[href="${h}"]`)!
    expect(desktop('/disputas').className).toContain('text-[var(--ink)]')
    expect(desktop('/ordenes').className).toContain('text-[var(--muted)]')
    expect(container.querySelector('nav[aria-label="Móvil"] a[href="/disputas"]')!.className).toContain('bg-[var(--surface)]')
    nav.path = '/'
  })
})
