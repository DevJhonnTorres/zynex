import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'

vi.mock('@/lib/config', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/config')>()),
  isConfigured: () => true,
}))
vi.mock('@/hooks/useAds', () => ({ useAds: () => ({ data: [], isLoading: false, isError: false }) }))
vi.mock('@/hooks/useTokenInfo', () => ({ useTokenInfo: () => undefined }))

import { BuyList } from './BuyList'

describe('BuyList', () => {
  it('sin anuncios muestra el estado vacío con acción a /vender', () => {
    render(<BuyList />)
    expect(screen.getByText('Aún no hay anuncios')).toBeInTheDocument()
    expect(screen.getByRole('img').getAttribute('src')).toContain('empty-ads.png')
    expect(screen.getByRole('link', { name: 'Publicar un anuncio' })).toHaveAttribute('href', '/vender')
  })
})
