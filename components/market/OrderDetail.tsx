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
import { paymentMethodLabel } from '@/lib/payment-methods'
import { Countdown } from './Countdown'
import { OrderActions } from './OrderActions'

/** Solo enteros decimales sin ceros a la izquierda y dentro de uint256; si no, undefined. */
export function parseOrderId(raw: string): bigint | undefined {
  if (!/^(0|[1-9]\d{0,77})$/.test(raw)) return undefined
  const id = BigInt(raw)
  return id < 2n ** 256n ? id : undefined
}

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

export function OrderDetail({ rawId }: { rawId: string }) {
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
          La aplicación aún no está configurada: faltan las direcciones del contrato. Vuelve pronto.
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
              Tiempo para pagar: <Countdown target={Number(o.payDeadline)} />
              <span className="block text-[13px] text-[var(--muted)]">
                Vence el {formatDate(Number(o.payDeadline))}
              </span>
            </p>
          )}
          {o.state === 'PAID' && (
            <p>
              El vendedor tiene hasta {formatDate(Number(o.confirmDeadline))} para confirmar:{' '}
              <Countdown target={Number(o.confirmDeadline)} />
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

      {role === 'Comprador' && (o.state === 'WAITING_PAYMENT' || o.state === 'PAID') && (
        <Card>
          <h3 className="font-display text-[20px] font-medium tracking-[-0.02em]">Datos de pago del vendedor</h3>
          <p className="mt-3 text-[15px] text-[var(--muted)]">
            Los datos de pago se mostrarán al activar el inicio de sesión
          </p>
        </Card>
      )}

      <Card>
        <h3 className="mb-4 font-display text-[20px] font-medium tracking-[-0.02em]">Acciones</h3>
        <OrderActions order={o} ad={a} account={address} />
      </Card>
    </div>
  )
}
