'use client'
import Link from 'next/link'
import { useAccount } from 'wagmi'
import { useQueries } from '@tanstack/react-query'
import { formatUnits } from 'viem'
import { AlertIcon } from '@primer/octicons-react'
import { Badge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { publicClient } from '@/hooks/publicClient'
import { useDisputedOrders, useIsArbiter } from '@/hooks/useDisputes'
import { useTokenInfo } from '@/hooks/useTokenInfo'
import { isConfigured } from '@/lib/config'
import { formatDate, shortAddress } from '@/lib/format'
import { fetchAd, type AdView, type OrderView } from '@/lib/reads'
import { VotePanel } from './VotePanel'

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <Card>
      <p className="flex items-center gap-2 text-[15px]">
        <AlertIcon size={16} /> {children}
      </p>
    </Card>
  )
}

function DisputeCard({ order, ad, account }: { order: OrderView; ad: AdView; account: string }) {
  const token = useTokenInfo(ad.token)
  const amount = token ? `${formatUnits(order.amount, token.decimals)} ${token.symbol}` : '…'
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href={`/ordenes/${order.id.toString()}`}
            className="font-mono text-[12px] text-[var(--muted)] underline"
          >
            Orden #{order.id.toString()}
          </Link>
          <p className="mt-1 font-display text-[28px] font-medium tracking-[-0.03em]">{amount}</p>
        </div>
        <Badge>En disputa</Badge>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-y-2 text-[14px]">
        <dt className="text-[var(--muted)]">Comprador</dt>
        <dd className="text-right font-mono">{shortAddress(order.buyer)}</dd>
        <dt className="text-[var(--muted)]">Vendedor</dt>
        <dd className="text-right font-mono">{shortAddress(ad.maker)}</dd>
        <dt className="text-[var(--muted)]">Disputa abierta</dt>
        <dd className="text-right">{formatDate(Number(order.disputeStart))}</dd>
      </dl>
      <div className="mt-5 border-t border-[var(--line)] pt-5">
        <VotePanel order={order} account={account} />
      </div>
    </Card>
  )
}

export function DisputesList() {
  const { address } = useAccount()
  const disputes = useDisputedOrders()
  const arbiter = useIsArbiter(address)
  const orders = disputes.data ?? []
  const ads = useQueries({
    queries: orders.map(o => ({
      queryKey: ['ads', 'one', o.adId.toString()],
      queryFn: () => fetchAd(publicClient, o.adId),
      staleTime: 10_000,
    })),
  })

  if (!isConfigured()) {
    return <Notice>La aplicación aún no está configurada: faltan la dirección del mercado, la del módulo de disputas y el bloque de despliegue. Vuelve pronto.</Notice>
  }
  if (!address) return <Notice>Conecta tu wallet para ver tus disputas.</Notice>
  if (disputes.isLoading || arbiter.isLoading) {
    return <p className="text-[15px] text-[var(--muted)]">Cargando disputas…</p>
  }
  if (disputes.isError || arbiter.isError) {
    return <p className="text-[15px]">No se pudieron cargar las disputas. Inténtalo de nuevo.</p>
  }
  if (ads.some(a => a.isLoading)) return <p className="text-[15px] text-[var(--muted)]">Cargando disputas…</p>
  if (ads.some(a => a.isError || !a.data)) {
    return <p className="text-[15px]">No se pudieron cargar las disputas. Inténtalo de nuevo.</p>
  }

  const me = address.toLowerCase()
  const isArbiter = arbiter.data === true
  const rows = orders
    .map((order, i) => ({ order, ad: ads[i].data as AdView }))
    .filter(({ order, ad }) => isArbiter || order.buyer.toLowerCase() === me || ad.maker.toLowerCase() === me)
    .sort((x, y) => (x.order.id < y.order.id ? 1 : x.order.id > y.order.id ? -1 : 0))

  if (rows.length === 0) {
    return (
      <EmptyState
        image="empty-orders"
        alt="Estantería con carpetas, sin disputas abiertas"
        title="No hay disputas abiertas para esta cuenta"
        description="Aquí ves las disputas en las que participas como comprador o vendedor. Las cuentas con rol de árbitro ven todas las disputas abiertas."
      />
    )
  }
  return (
    <div className="flex flex-col gap-6">
      {isArbiter && (
        <p className="text-[14px] text-[var(--muted)]">
          Tu cuenta tiene rol de árbitro: ves todas las disputas abiertas. Solo cuenta un voto de árbitro por disputa.
        </p>
      )}
      {rows.map(({ order, ad }) => (
        <DisputeCard key={order.id.toString()} order={order} ad={ad} account={address} />
      ))}
    </div>
  )
}
