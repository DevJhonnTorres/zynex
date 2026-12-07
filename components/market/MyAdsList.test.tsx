import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { AdView } from '@/lib/reads'

const ME = '0x00000000000000000000000000000000000000b1'
const state = {
  address: ME as string | undefined,
  configured: true,
  wrongNetwork: false,
  ads: [] as AdView[],
  isLoading: false,
  isError: false,
  closeAd: vi.fn(),
}

vi.mock('wagmi', () => ({
  useAccount: () => ({ address: state.address, isConnected: Boolean(state.address) }),
}))
vi.mock('@/lib/config', () => ({ isConfigured: () => state.configured }))
vi.mock('@/hooks/useAds', () => ({
  useMyAds: () => ({ data: state.ads, isLoading: state.isLoading, isError: state.isError }),
}))
vi.mock('@/hooks/useMarketWrite', () => ({
  useMarketWrite: () => ({ closeAd: state.closeAd, wrongNetwork: state.wrongNetwork, pending: false }),
}))
vi.mock('@/hooks/useTokenInfo', () => ({
  useTokenInfo: () => ({ symbol: 'USDT', decimals: 6 }),
}))

import { MyAdsList } from './MyAdsList'

function ad(over: Partial<AdView> = {}): AdView {
  return {
    id: 1n, maker: ME, token: '0x00000000000000000000000000000000000000c1', active: true,
    fiat: '0x434f50', paymentWindow: 1800, fills: 1, paymentMethod: '0x00',
    total: 1000_000000n, minFill: 300_000000n, remaining: 600_000000n, price: 4000_000000n,
    ...over,
  } as AdView
}

beforeEach(() => {
  state.address = ME
  state.configured = true
  state.wrongNetwork = false
  state.isLoading = false
  state.isError = false
  state.ads = []
  state.closeAd = vi.fn().mockResolvedValue({ ok: true, hash: '0x1' })
})

describe('MyAdsList', () => {
  it('no conectado muestra el aviso', () => {
    state.address = undefined
    render(<MyAdsList />)
    expect(screen.getByText(/conecta tu wallet/i)).toBeInTheDocument()
  })

  it('no configurado muestra el aviso', () => {
    state.configured = false
    render(<MyAdsList />)
    expect(screen.getByText(/aún no está configurada/i)).toBeInTheDocument()
  })

  it('estado vacío en texto con enlace a vender', () => {
    render(<MyAdsList />)
    expect(screen.getByText(/aún no has publicado anuncios/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /publicar un anuncio/i })).toHaveAttribute('href', '/vender')
    expect(screen.getByRole('img').getAttribute('src')).toContain('empty-ads.png')
  })

  it('muestra estado, total, remanente, compras y método', () => {
    state.ads = [ad()]
    render(<MyAdsList />)
    expect(screen.getByText('Activo')).toBeInTheDocument()
    expect(screen.getByText(/1000 USDT/)).toBeInTheDocument()
    expect(screen.getByText(/600 USDT/)).toBeInTheDocument()
    expect(screen.getByText(/Compras 1\/3/)).toBeInTheDocument()
    expect(screen.getByText(/4\.000/)).toBeInTheDocument()
    expect(screen.getByText('Otro')).toBeInTheDocument()
  })

  it('solo los anuncios activos con saldo tienen "Cerrar anuncio"', () => {
    state.ads = [
      ad({ id: 1n }),
      ad({ id: 2n, active: false, remaining: 0n }),
      ad({ id: 3n, active: true, remaining: 0n, fills: 3 }),
    ]
    render(<MyAdsList />)
    expect(screen.getByText('Activo')).toBeInTheDocument()
    expect(screen.getByText('Cerrado')).toBeInTheDocument()
    expect(screen.getByText('Agotado')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /cerrar anuncio/i })).toHaveLength(1)
  })

  it('cerrar pide confirmación y no envía closeAd hasta confirmar', async () => {
    state.ads = [ad({ id: 7n })]
    render(<MyAdsList />)
    fireEvent.click(screen.getByRole('button', { name: /cerrar anuncio/i }))
    expect(state.closeAd).not.toHaveBeenCalled()
    expect(screen.getByText(/lo reservado por órdenes abiertas no se libera hasta que terminen/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /confirmar cierre/i }))
    await waitFor(() => expect(state.closeAd).toHaveBeenCalledWith(7n))
  })

  it('cancelar la confirmación no envía nada', () => {
    state.ads = [ad()]
    render(<MyAdsList />)
    fireEvent.click(screen.getByRole('button', { name: /cerrar anuncio/i }))
    fireEvent.click(screen.getByRole('button', { name: /^cancelar$/i }))
    expect(state.closeAd).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: /cerrar anuncio/i })).toBeInTheDocument()
  })

  it('error al cerrar se muestra en esa tarjeta', async () => {
    state.closeAd = vi.fn().mockResolvedValue({ ok: false, error: 'Solo el vendedor puede hacer esto' })
    state.ads = [ad()]
    render(<MyAdsList />)
    fireEvent.click(screen.getByRole('button', { name: /cerrar anuncio/i }))
    fireEvent.click(screen.getByRole('button', { name: /confirmar cierre/i }))
    expect(await screen.findByText('Solo el vendedor puede hacer esto')).toBeInTheDocument()
  })

  it('red equivocada deshabilita la confirmación', () => {
    state.wrongNetwork = true
    state.ads = [ad()]
    render(<MyAdsList />)
    fireEvent.click(screen.getByRole('button', { name: /cerrar anuncio/i }))
    expect(screen.getByText('Cambia a Base Sepolia')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /confirmar cierre/i })).toBeDisabled()
  })

  it('sin tarjetas de otros: cada tarjeta es independiente', () => {
    state.ads = [ad({ id: 1n }), ad({ id: 2n })]
    render(<MyAdsList />)
    const btns = screen.getAllByRole('button', { name: /cerrar anuncio/i })
    fireEvent.click(btns[0])
    expect(screen.getAllByRole('button', { name: /confirmar cierre/i })).toHaveLength(1)
    expect(within(document.body).getAllByRole('button', { name: /cerrar anuncio/i })).toHaveLength(1)
  })
})
