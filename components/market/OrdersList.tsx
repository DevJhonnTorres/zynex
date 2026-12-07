'use client'
import Link from 'next/link'
import { useAccount } from 'wagmi'
import { formatUnits } from 'viem'
import { AlertIcon, ChevronRightIcon } from '@primer/octicons-react'
import { Badge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { useAd } from '@/hooks/useAds'
import { useOrders } from '@/hooks/useOrders'
import { useTokenInfo } from '@/hooks/useTokenInfo'
import { isConfigured } from '@/lib/config'
import { shortAddress } from '@/lib/format'
import { ORDER_STATE_LABELS } from '@/lib/market'
import type { OrderView } from '@/lib/reads'

function OrderRow({ order, role }: { order: OrderView; role: 'buyer' | 'seller' }) {
  const { data: ad } = useAd(order.adId)
  const token = useTokenInfo(ad?.token)
  const counterpart = role === 'buyer' ? ad?.maker : order.buyer
  const amount = token ? formatUnits(order.amount, token.decimals) : '…'
  return (
    <Link href={`/ordenes/${order.id.toString()}`} className="block no-underline">
      <Card hover>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-mono text-[12px] text-[var(--muted)]">Orden #{order.id.toString()}</p>
            <p className="mt-1 font-display text-[24px] font-medium tracking-[-0.03em]">
              {amount} {token?.symbol ?? ''}
            </p>
            <p className="mt-1 text-[14px] text-[var(--muted)]">
              {role === 'buyer' ? 'Vendedor' : 'Comprador'}:{' '}
              <span className="font-mono">{counterpart ? shortAddress(counterpart) : '…'}</span>
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Badge tone={order.state === 'WAITING_PAYMENT' || order.state === 'PAID' ? 'live' : 'neutral'}>
              {ORDER_STATE_LABELS[order.state]}
            </Badge>
            <ChevronRightIcon size={16} />
          </div>
        </div>
      </Card>
    </Link>
  )
}

function Group({ title, orders, role }: { title: string; orders: OrderView[]; role: 'buyer' | 'seller' }) {
  return (
    <section className="flex flex-col gap-4" aria-label={title}>
      <h3 className="font-display text-[22px] font-medium tracking-[-0.02em]">{title}</h3>
      {orders.length === 0 ? (
        <p className="text-[15px] text-[var(--muted)]">No tienes órdenes en este grupo.</p>
      ) : (
        orders.map(o => <OrderRow key={o.id.toString()} order={o} role={role} />)
      )}
    </section>
  )
}

export function OrdersList() {
  const { address } = useAccount()
  const { data: orders, isLoading, isError } = useOrders(address)

  if (!isConfigured()) {
    return (
      <Card>
        <p className="flex items-center gap-2 text-[15px]">
          <AlertIcon size={16} />
          La aplicación aún no está configurada: faltan la dirección del mercado, la del módulo de disputas y el bloque de despliegue. Vuelve pronto.
        </p>
      </Card>
    )
  }
  if (!address) {
    return (
      <Card>
        <p className="flex items-center gap-2 text-[15px]">
          <AlertIcon size={16} /> Conecta tu wallet para ver tus órdenes.
        </p>
      </Card>
    )
  }
  if (isLoading) return <p className="text-[15px] text-[var(--muted)]">Cargando tus órdenes…</p>
  if (isError) return <p className="text-[15px]">No se pudieron cargar tus órdenes. Inténtalo de nuevo.</p>

  const me = address.toLowerCase()
  const sorted = [...(orders ?? [])].sort((a, b) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0))
  if (sorted.length === 0) {
    return (
      <EmptyState
        image="empty-orders"
        alt="Estantería con carpetas, aún sin órdenes"
        title="Aún no tienes órdenes"
        description="Cuando compres o vendas, tus órdenes aparecerán aquí."
        action={{ label: 'Ver anuncios', href: '/comprar' }}
      />
    )
  }
  const asBuyer = sorted.filter(o => o.buyer.toLowerCase() === me)
  const asSeller = sorted.filter(o => o.buyer.toLowerCase() !== me)
  return (
    <div className="flex flex-col gap-10">
      <Group title="Como comprador" orders={asBuyer} role="buyer" />
      <Group title="Como vendedor" orders={asSeller} role="seller" />
    </div>
  )
}
