import { render, screen, within } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import Home from './page'

describe('landing', () => {
  it('renderiza el hero con H1, estado beta y CTAs', () => {
    render(<Home />)
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(h1).toHaveTextContent(/compra y vende cripto/i)
    expect(h1.querySelector('em')).not.toBeNull()
    expect(screen.getByText(/base sepolia/i)).toBeInTheDocument()
    expect(screen.getByAltText(/moneda/i)).toBeInTheDocument()
  })

  it('muestra los 3 pasos en orden', () => {
    render(<Home />)
    const how = screen.getByRole('region', { name: /cómo funciona/i })
    const titles = within(how).getAllByRole('heading', { level: 3 }).map(h => h.textContent)
    expect(titles).toEqual(['Publica', 'Negocia', 'Recibe'])
    expect(within(how).getAllByRole('img')).toHaveLength(3)
  })

  it('muestra las 3 tarjetas de seguridad', () => {
    render(<Home />)
    const sec = screen.getByRole('region', { name: /seguridad/i })
    const titles = within(sec).getAllByRole('heading', { level: 3 }).map(h => h.textContent)
    expect(titles).toEqual(['Escrow en contrato', 'Disputas con árbitro (2 de 3 votos)', 'Comisión del 1% en el contrato'])
  })

  it('enlaza a /comprar y /vender y no renderiza <main>', () => {
    const { container } = render(<Home />)
    expect(screen.getAllByRole('link', { name: 'Comprar' }).every(l => l.getAttribute('href') === '/comprar')).toBe(true)
    expect(screen.getAllByRole('link', { name: 'Vender' }).every(l => l.getAttribute('href') === '/vender')).toBe(true)
    expect(screen.getAllByRole('link', { name: 'Comprar' }).length).toBeGreaterThanOrEqual(2)
    expect(container.querySelector('main')).toBeNull()
  })

  it('los CTA del bloque oscuro tienen foco visible y el H1 no promete "sin intermediarios"', () => {
    const { container } = render(<Home />)
    expect(screen.getByRole('heading', { level: 1 })).not.toHaveTextContent(/sin intermediarios/i)
    const cta = container.querySelector('section.bg-\\[var\\(--ink\\)\\]') as HTMLElement
    const links = within(cta).getAllByRole('link')
    expect(links).toHaveLength(2)
    links.forEach(l => expect(l.className).toContain('focus-visible:!outline-white'))
  })

  it('describe con precisión quién puede disputar', () => {
    render(<Home />)
    expect(screen.queryByText(/cualquiera puede abrir una disputa/i)).toBeNull()
    expect(screen.getByText(/solo una orden pagada puede disputarse/i)).toBeInTheDocument()
  })
})
