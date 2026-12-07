import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const BUYER = '0x00000000000000000000000000000000000000b1'
const SELLER = '0x00000000000000000000000000000000000000a1'
const OTHER = '0x00000000000000000000000000000000000000c9'

const s = { account: undefined as string | undefined, arbiter: false, configured: true }

vi.mock('wagmi', () => ({ useAccount: () => ({ address: s.account }) }))
vi.mock('@/lib/config', () => ({ isConfigured: () => s.configured }))
vi.mock('@/hooks/publicClient', () => ({ publicClient: {} }))
vi.mock('@/hooks/useTokenInfo', () => ({ useTokenInfo: () => ({ symbol: 'USDT', decimals: 6 }) }))
vi.mock('@/hooks/useDisputes', () => ({
  useDisputedOrders: () => ({
    isLoading: false, isError: false,
    data: [
      { id: 1n, adId: 1n, buyer: BUYER, amount: 5_000000n, state: 'DISPUTED', payDeadline: 0n, confirmDeadline: 0n, disputeStart: 1000n },
      { id: 2n, adId: 2n, buyer: OTHER, amount: 7_000000n, state: 'DISPUTED', payDeadline: 0n, confirmDeadline: 0n, disputeStart: 1000n },
    ],
  }),
  useIsArbiter: () => ({ isLoading: false, isError: false, data: s.arbiter }),
}))
vi.mock('@tanstack/react-query', () => ({
  useQueries: ({ queries }: { queries: unknown[] }) =>
    queries.map((_, i) => ({ isLoading: false, isError: false, data: { maker: i === 0 ? SELLER : OTHER, token: '0x1' } })),
}))
vi.mock('./VotePanel', () => ({ VotePanel: ({ order }: any) => <div>panel {order.id.toString()}</div> }))

import { DisputesList } from './DisputesList'

beforeEach(() => { s.account = BUYER; s.arbiter = false; s.configured = true })

describe('DisputesList', () => {
  it('una parte ve solo sus disputas', () => {
    render(<DisputesList />)
    expect(screen.getByText('panel 1')).toBeInTheDocument()
    expect(screen.queryByText('panel 2')).toBeNull()
  })

  it('el vendedor (maker del anuncio) también las ve', () => {
    s.account = SELLER
    render(<DisputesList />)
    expect(screen.getByText('panel 1')).toBeInTheDocument()
  })

  it('un árbitro ve todas', () => {
    s.account = '0x00000000000000000000000000000000000000f1'
    s.arbiter = true
    render(<DisputesList />)
    expect(screen.getByText('panel 1')).toBeInTheDocument()
    expect(screen.getByText('panel 2')).toBeInTheDocument()
  })

  it('un tercero ve el estado vacío explicativo', () => {
    s.account = '0x00000000000000000000000000000000000000f2'
    render(<DisputesList />)
    expect(screen.getByText(/no hay disputas abiertas/i)).toBeInTheDocument()
    expect(screen.getByText(/rol de árbitro/i)).toBeInTheDocument()
    expect(screen.getByRole('img').getAttribute('src')).toContain('empty-orders.png')
  })

  it('desconectado pide conectar la wallet', () => {
    s.account = undefined
    render(<DisputesList />)
    expect(screen.getByText(/conecta tu wallet/i)).toBeInTheDocument()
  })
})
