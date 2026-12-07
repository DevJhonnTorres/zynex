import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { Button } from './Button'
import { Badge } from './Badge'
import { SectionHeading } from './SectionHeading'

describe('ui', () => {
  it('Button primary renderiza fondo ink', () => {
    render(<Button variant="primary">Comprar</Button>)
    expect(screen.getByRole('button', { name: 'Comprar' }).className).toContain('bg-[var(--ink)]')
  })

  it('Badge tone="live" renderiza el punto verde', () => {
    const { container } = render(<Badge tone="live">En vivo</Badge>)
    const dot = container.querySelector('.pulse-dot')
    expect(dot).toBeInTheDocument()
    expect(dot?.className).toContain('bg-[var(--ok)]')
  })

  it('SectionHeading muestra número y eyebrow', () => {
    render(<SectionHeading number="01" eyebrow="Mercado" title="Anuncios" />)
    expect(screen.getByText('01')).toBeInTheDocument()
    expect(screen.getByText('Mercado')).toBeInTheDocument()
  })

  it('SectionHeading usa h2 por defecto y h1 con level="h1"', () => {
    const { rerender } = render(<SectionHeading eyebrow="Mercado" title="Anuncios" />)
    expect(screen.getByRole('heading', { level: 2, name: 'Anuncios' })).toBeInTheDocument()
    rerender(<SectionHeading level="h1" eyebrow="Mercado" title="Anuncios" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Anuncios' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
  })
})
