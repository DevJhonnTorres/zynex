'use client'
import Link from 'next/link'
import { useAccount } from 'wagmi'
import { formatUnits } from 'viem'
import { AlertIcon } from '@primer/octicons-react'
import { Badge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { useAd } from '@/hooks/useAds'
import { useOrder } from '@/hooks/useOrders'
import { useTokenInfo } from '@/hooks/useTokenInfo'
import { isConfigured } from '@/lib/config'
import { formatDate, shortAddress } from '@/lib/format'
import { ORDER_STATE_LABELS, calcFee, formatCop } from '@/lib/market'
import { parseOrderId } from '@/lib/order-id'
import { paymentMethodLabel } from '@/lib/payment-methods'
import { Countdown, useNowSec } from './Countdown'
import { OrderActions } from './OrderActions'
import { PaymentDetailsPanel } from './PaymentDetailsPanel'

export { parseOrderId }

const TERMINAL_NOTES: Record<string, string> = {
  RELEASED: 'Los fondos fueron liberados al comprador.',
  CANCELLED: 'La orden fue cancelada por el comprador.',
  EXPIRED: 'La orden expiró porque no se marcó el pago a tiempo.',
  RESOLVED: 'La disputa fue resuelta.',
}

function NotFound({ message }: { message: string }) {
  return (
    <Card>
      <p className="flex items-center gap-2 text-[15px]">
        <AlertIcon size={16} /> {message}
      </p>
      <p className="mt-3 text-[14px]">
        <Link href="/ordenes" className="underline">
          Ver mis órdenes
        </Link>
      </p>
    </Card>
  )
}

const WARN_SECONDS = 5 * 60

export function OrderDetail({ rawId, now }: { rawId: string; /** Reloj inyectable (segundos unix) para pruebas. */ now?: number }) {
  const nowSec = useNowSec(now)
  const id = parseOrderId(rawId)
  const { address } = useAccount()
  const order = useOrder(id)
  const adId = order.data && order.data.state !== 'NONE' ? order.data.adId : undefined
  const ad = useAd(adId)
  const token = useTokenInfo(ad.data?.token)

  if (id === undefined) return <NotFound message="Orden no encontrada" />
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
  if (order.isLoading) return <p className="text-[15px] text-[var(--muted)]">Cargando la orden…</p>
  if (order.isError || !order.data) {
    return <NotFound message="No se pudo cargar la orden. Inténtalo de nuevo." />
  }
  const o = order.data
  if (o.state === 'NONE') return <NotFound message="Orden no encontrada" />
  if (ad.isLoading) return <p className="text-[15px] text-[var(--muted)]">Cargando la orden…</p>
  if (ad.isError || !ad.data) {
    return <NotFound message="No se pudo cargar el anuncio de la orden. Inténtalo de nuevo." />
  }
  const a = ad.data

  const me = address?.toLowerCase()
  const role =
    me && me === o.buyer.toLowerCase()
      ? 'Comprador'
      : me && me === a.maker.toLowerCase()
        ? 'Vendedor'
        : 'Espectador'

  const decimals = token?.decimals
  const symbol = token?.symbol ?? ''
  const { fee, net } = calcFee(o.amount)
  const money = (v: bigint) => (decimals !== undefined ? `${formatUnits(v, decimals)} ${symbol}` : '…')
  const total = decimals !== undefined ? `$ ${formatCop(a.price, o.amount, decimals)} COP` : '…'

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[12px] text-[var(--muted)]">Orden #{o.id.toString()}</p>
            <p className="mt-1 font-display text-[32px] font-medium tracking-[-0.03em]">{money(o.amount)}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge tone={o.state === 'WAITING_PAYMENT' || o.state === 'PAID' ? 'live' : 'neutral'}>
              {ORDER_STATE_LABELS[o.state]}
            </Badge>
            <Badge>{role}</Badge>
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-y-2 text-[14px]">
          <dt className="text-[var(--muted)]">Comisión (1%)</dt>
          <dd className="text-right font-mono">{money(fee)}</dd>
          <dt className="text-[var(--muted)]">Neto para el comprador</dt>
          <dd className="text-right font-mono">{money(net)}</dd>
          <dt className="text-[var(--muted)]">Total a pagar</dt>
          <dd className="text-right font-mono">{total}</dd>
          <dt className="text-[var(--muted)]">Método de pago</dt>
          <dd className="text-right">{paymentMethodLabel(a.paymentMethod)}</dd>
          <dt className="text-[var(--muted)]">Comprador</dt>
          <dd className="text-right font-mono">{shortAddress(o.buyer)}</dd>
          <dt className="text-[var(--muted)]">Vendedor</dt>
          <dd className="text-right font-mono">{shortAddress(a.maker)}</dd>
        </dl>
      </Card>

      <Card>
        <h3 className="font-display text-[20px] font-medium tracking-[-0.02em]">Estado y plazos</h3>
        <div className="mt-3 flex flex-col gap-2 text-[15px]">
          {o.state === 'WAITING_PAYMENT' && (
            <p>
              Tiempo para pagar: <Countdown target={Number(o.payDeadline)} now={now} />
              <span className="block text-[13px] text-[var(--muted)]">
                Vence el {formatDate(Number(o.payDeadline))}
              </span>
            </p>
          )}
          {o.state === 'WAITING_PAYMENT' && role === 'Comprador' && Number(o.payDeadline) - nowSec > 0 && Number(o.payDeadline) - nowSec < WARN_SECONDS && (
            <p role="alert" className="flex items-start gap-2 text-[14px]">
              <AlertIcon size={16} className="mt-0.5 shrink-0" />
              Quedan menos de 5 minutos: si tu transacción se confirma después del plazo, fallará
            </p>
          )}
          {o.state === 'WAITING_PAYMENT' && role === 'Comprador' && Number(o.payDeadline) - nowSec <= 0 && (
            <p role="alert" className="flex items-start gap-2 text-[14px]">
              <AlertIcon size={16} className="mt-0.5 shrink-0" />
              El plazo venció. Si ya pagaste, contacta al vendedor y revisa que tu pago llegó; esta orden solo puede expirar.
            </p>
          )}
          {o.state === 'PAID' && (
            <p>
              El vendedor tiene hasta {formatDate(Number(o.confirmDeadline))} para confirmar:{' '}
              <Countdown target={Number(o.confirmDeadline)} now={now} />
            </p>
          )}
          {o.state === 'DISPUTED' && (
            <p>
              <strong>En disputa.</strong> Los fondos están retenidos hasta que se resuelva.{' '}
              <Link href="/disputas" className="underline">
                Ir a disputas
              </Link>
            </p>
          )}
          {TERMINAL_NOTES[o.state] && <p>{TERMINAL_NOTES[o.state]}</p>}
        </div>
      </Card>

      {(role === 'Comprador' || role === 'Vendedor') &&
        (o.state === 'WAITING_PAYMENT' || o.state === 'PAID' || o.state === 'DISPUTED') && (
          <PaymentDetailsPanel orderId={o.id} role={role} adPaymentMethod={a.paymentMethod} />
        )}

      <Card>
        <h3 className="mb-4 font-display text-[20px] font-medium tracking-[-0.02em]">Acciones</h3>
        <OrderActions order={o} ad={a} account={address} />
      </Card>
    </div>
  )
}
