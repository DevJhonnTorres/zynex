import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'

vi.mock('wagmi', () => ({ useAccount: () => ({ address: '0x00000000000000000000000000000000000000b1' }) }))
vi.mock('@/lib/config', () => ({ isConfigured: () => true }))
vi.mock('@/hooks/useOrders', () => ({ useOrders: () => ({ data: [], isLoading: false, isError: false }) }))
vi.mock('@/hooks/useAds', () => ({ useAd: () => ({ data: undefined }) }))
vi.mock('@/hooks/useTokenInfo', () => ({ useTokenInfo: () => undefined }))

import { OrdersList } from './OrdersList'

describe('OrdersList', () => {
  it('sin órdenes muestra el estado vacío con acción a /comprar', () => {
    render(<OrdersList />)
    expect(screen.getByText('Aún no tienes órdenes')).toBeInTheDocument()
    expect(screen.getByRole('img').getAttribute('src')).toContain('empty-orders.png')
    expect(screen.getByRole('link', { name: 'Ver anuncios' })).toHaveAttribute('href', '/comprar')
  })
})
