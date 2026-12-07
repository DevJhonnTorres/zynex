import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'

for (const m of ['BuyList', 'CreateAdForm', 'MyAdsList', 'PaymentDetailsForm', 'OrdersList', 'OrderDetail', 'DisputesList']) {
  vi.doMock(`@/components/market/${m}`, () => ({ [m]: () => <div>{m}</div> }))
}

describe('páginas internas: exactamente un h1', () => {
  it.each([
    ['comprar', () => import('./comprar/page'), 'Compra USDT con COP'],
    ['vender', () => import('./vender/page'), 'Publica tu anuncio'],
    ['mis-ads', () => import('./mis-ads/page'), 'Mis anuncios'],
    ['ordenes', () => import('./ordenes/page'), 'Mis órdenes'],
    ['disputas', () => import('./disputas/page'), 'Disputas'],
  ])('%s', async (_n, load, title) => {
    const Page = (await load()).default as () => React.ReactElement
    render(<Page />)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(title)
  })

  it('ordenes/[id]', async () => {
    const Page = (await import('./ordenes/[id]/page')).default
    render(await Page({ params: Promise.resolve({ id: '7' }) }))
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })
})
