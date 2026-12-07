import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/config', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/config')>()),
  isConfigured: () => true,
}))
const ads = { list: [] as unknown[] }
vi.mock('@/hooks/useAds', () => ({ useAds: () => ({ data: ads.list, isLoading: false, isError: false }) }))
vi.mock('@/components/market/AdCard', () => ({ AdCard: ({ ad }: { ad: { id: bigint } }) => <div>ad-{ad.id.toString()}</div> }))
vi.mock('@/hooks/useTokenInfo', () => ({ useTokenInfo: () => undefined }))

import { BuyList } from './BuyList'

describe('BuyList', () => {
  beforeEach(() => {
    ads.list = []
  })

  it('sin anuncios muestra el estado vacío con acción a /vender', () => {
    render(<BuyList />)
    expect(screen.getByText('Aún no hay anuncios')).toBeInTheDocument()
    expect(screen.getByRole('img').getAttribute('src')).toContain('empty-ads.png')
    expect(screen.getByRole('link', { name: 'Publicar un anuncio' })).toHaveAttribute('href', '/vender')
  })

  it('si los filtros ocultan todos los anuncios muestra "Ningún anuncio coincide" y Limpiar filtros', () => {
    ads.list = [{ id: 1n, token: '0xT', price: 4000_000000n }, { id: 2n, token: '0xT', price: 4100_000000n }]
    render(<BuyList />)
    expect(screen.getByText('ad-1')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/precio mínimo/i), { target: { value: '9999' } })
    expect(screen.queryByText('ad-1')).toBeNull()
    expect(screen.getByText('Ningún anuncio coincide con los filtros')).toBeInTheDocument()
    expect(screen.queryByText('Aún no hay anuncios')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }))
    expect(screen.getByText('ad-1')).toBeInTheDocument()
    expect(screen.getByText('ad-2')).toBeInTheDocument()
    expect(screen.queryByText('Ningún anuncio coincide con los filtros')).toBeNull()
  })

  it('sin anuncios y sin filtros sigue mostrando "Aún no hay anuncios"', () => {
    render(<BuyList />)
    expect(screen.getByText('Aún no hay anuncios')).toBeInTheDocument()
    expect(screen.queryByText('Ningún anuncio coincide con los filtros')).toBeNull()
  })
})
