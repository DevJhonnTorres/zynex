import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { EmptyState } from './EmptyState'

describe('EmptyState', () => {
  it('renderiza imagen con alt, título, línea y acción', () => {
    render(
      <EmptyState
        image="empty-ads"
        alt="Estantes de almacén vacíos"
        title="Aún no hay anuncios"
        description="Sé el primero."
        action={{ label: 'Publicar un anuncio', href: '/vender' }}
      />,
    )
    const img = screen.getByAltText('Estantes de almacén vacíos')
    expect(img.getAttribute('src')).toContain('empty-ads.png')
    expect(screen.getByText('Aún no hay anuncios')).toBeInTheDocument()
    expect(screen.getByText('Sé el primero.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Publicar un anuncio' })).toHaveAttribute('href', '/vender')
  })

  it('sin acción no renderiza enlace', () => {
    render(<EmptyState image="empty-orders" alt="Archivador" title="Nada" />)
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('el título es un h2 (no salta niveles bajo el h1 de la página)', () => {
    render(<EmptyState image="empty-orders" alt="Archivador" title="Nada" />)
    expect(screen.getByRole('heading', { level: 2, name: 'Nada' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 3 })).toBeNull()
  })
})
