'use client'
import { useState } from 'react'
import { AlertIcon, CheckCircleIcon } from '@primer/octicons-react'
import { Button } from '@/components/ui/Button'
import { useMarketWrite, type WriteResult } from '@/hooks/useMarketWrite'
import { availableActions, type OrderAction } from '@/lib/market'
import { paymentMethodLabel } from '@/lib/payment-methods'
import type { AdView, OrderView } from '@/lib/reads'
import { useNowSec } from './Countdown'

type Handled = Exclude<OrderAction, 'vote'>

const LABELS: Record<Handled, string> = {
  markPaid: 'Ya pagué',
  cancel: 'Cancelar orden',
  expire: 'Expirar orden',
  release: 'Liberar fondos',
  openDispute: 'Abrir disputa',
}

const CONFIRM_LABELS: Partial<Record<Handled, string>> = {
  markPaid: 'Confirmar pago',
  cancel: 'Confirmar cancelación',
  release: 'Confirmar liberación',
  openDispute: 'Confirmar disputa',
}

const PENDING_LABELS: Record<Handled, string> = {
  markPaid: 'Marcando…',
  cancel: 'Cancelando…',
  expire: 'Expirando…',
  release: 'Liberando…',
  openDispute: 'Abriendo disputa…',
}

type Notice = { kind: 'ok' } | { kind: 'unconfirmed'; text: string } | { kind: 'error'; text: string }

interface OrderActionsProps {
  order: OrderView
  ad: Pick<AdView, 'maker' | 'paymentMethod'>
  account: string | undefined
  /** Reloj inyectable (segundos unix) para pruebas. */
  now?: number
}

export function OrderActions({ order, ad, account, now }: OrderActionsProps) {
  const nowSec = useNowSec(now)
  const write = useMarketWrite()
  const { wrongNetwork, pending } = write
  const [confirming, setConfirming] = useState<Handled | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)

  const actions = availableActions(order, ad, account, nowSec).filter(
    (a): a is Handled => a !== 'vote',
  )
  // La confirmación solo vale mientras la acción siga disponible con datos frescos.
  const active = confirming && actions.includes(confirming) ? confirming : null

  async function execute(action: Handled) {
    if (wrongNetwork || pending) return
    // Revalida con el reloj y la orden actuales justo antes de firmar.
    const fresh = availableActions(order, ad, account, now ?? Math.floor(Date.now() / 1000))
    if (!fresh.includes(action)) {
      setConfirming(null)
      setNotice({ kind: 'error', text: 'La orden cambió. Actualiza e inténtalo de nuevo' })
      return
    }
    setNotice(null)
    let res: WriteResult
    switch (action) {
      case 'markPaid': res = await write.markPaid(order.id); break
      case 'cancel': res = await write.cancelOrder(order.id); break
      case 'expire': res = await write.expireOrder(order.id); break
      case 'release': res = await write.release(order.id); break
      case 'openDispute': res = await write.openDispute(order.id); break
    }
    setConfirming(null)
    if (res.ok) setNotice({ kind: 'ok' })
    else if (res.unconfirmed) setNotice({ kind: 'unconfirmed', text: res.error })
    else setNotice({ kind: 'error', text: res.error })
  }

  function onPick(action: Handled) {
    if (wrongNetwork || pending) return
    setNotice(null)
    if (CONFIRM_LABELS[action]) setConfirming(action)
    else void execute(action)
  }

  return (
    <div className="flex flex-col gap-4">
      {!account && (
        <p className="flex items-center gap-2 text-[14px] text-[var(--muted)]">
          <AlertIcon size={16} /> Conecta tu wallet para operar esta orden.
        </p>
      )}
      {account && actions.length > 0 && wrongNetwork && (
        <p className="flex items-center gap-2 text-[14px] text-[var(--ink)]">
          <AlertIcon size={16} />
          <span>Cambia a Base Sepolia</span>
        </p>
      )}

      {active ? (
        <div className="flex flex-col gap-3 border border-[var(--line)] p-4">
          <ConfirmCopy action={active} paymentMethod={ad.paymentMethod} />
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => void execute(active)} disabled={wrongNetwork || pending}>
              {pending ? PENDING_LABELS[active] : CONFIRM_LABELS[active]}
            </Button>
            <Button variant="box" onClick={() => setConfirming(null)} disabled={pending}>
              Volver
            </Button>
          </div>
        </div>
      ) : (
        actions.length > 0 && (
          <div className="flex flex-wrap gap-3">
            {actions.map(action => (
              <Button
                key={action}
                variant={action === 'release' || action === 'markPaid' || action === 'expire' ? 'primary' : 'box'}
                onClick={() => onPick(action)}
                disabled={wrongNetwork || pending}
              >
                {LABELS[action]}
              </Button>
            ))}
          </div>
        )
      )}

      {notice?.kind === 'ok' && (
        <p role="status" className="flex items-center gap-2 text-[14px] text-[var(--ink)]">
          <CheckCircleIcon size={16} /> Transacción confirmada.
        </p>
      )}
      {notice?.kind === 'unconfirmed' && (
        <p role="status" className="flex items-center gap-2 text-[14px] text-[var(--ink)]">
          <AlertIcon size={16} /> {notice.text}. Revisa el estado de la orden en unos minutos antes de repetir la acción.
        </p>
      )}
      {notice?.kind === 'error' && (
        <p role="alert" className="flex items-center gap-2 text-[14px] text-[var(--ink)]">
          <AlertIcon size={16} /> {notice.text}
        </p>
      )}
    </div>
  )
}

function ConfirmCopy({ action, paymentMethod }: { action: Handled; paymentMethod: string }) {
  if (action === 'release') {
    return (
      <div className="flex flex-col gap-2 text-[14px]">
        <p className="font-medium">¿Ya recibiste el pago en tu cuenta?</p>
        <p className="flex items-start gap-2">
          <AlertIcon size={16} className="mt-0.5 shrink-0" />
          <span>
            Liberar los fondos es irreversible: se envían al comprador (menos la comisión del 1%) y no
            se pueden recuperar.
          </span>
        </p>
      </div>
    )
  }
  if (action === 'markPaid') {
    return (
      <div className="flex flex-col gap-2 text-[14px]">
        <p className="font-medium">{`¿Ya enviaste el pago por ${paymentMethodLabel(paymentMethod)}?`}</p>
        <p className="text-[var(--muted)]">
          Si marcas la orden como pagada sin haber enviado el dinero, el vendedor podría abrir una disputa.
        </p>
      </div>
    )
  }
  if (action === 'cancel') {
    return (
      <div className="flex flex-col gap-2 text-[14px]">
        <p className="font-medium">¿Seguro que quieres cancelar la orden?</p>
        <p className="text-[var(--muted)]">No envíes dinero si cancelas. La acción no se puede deshacer.</p>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-2 text-[14px]">
      <p className="font-medium">¿Seguro que quieres abrir una disputa?</p>
      <p className="text-[var(--muted)]">
        Los fondos quedarán retenidos hasta que se resuelva la disputa.
      </p>
    </div>
  )
}
