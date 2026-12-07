'use client'
import { useRef, useState } from 'react'
import type { Address } from 'viem'
import { AlertIcon, CheckCircleIcon } from '@primer/octicons-react'
import { Button } from '@/components/ui/Button'
import { useDispute } from '@/hooks/useDisputes'
import { useMarketWrite, type WriteResult } from '@/hooks/useMarketWrite'
import { formatDate } from '@/lib/format'
import { DISPUTE_TIMEOUT } from '@/lib/market'
import type { OrderView } from '@/lib/reads'
import { Countdown, useNowSec } from './Countdown'

type Side = 'buyer' | 'seller'
type Notice = { kind: 'ok'; text: string } | { kind: 'unconfirmed'; text: string } | { kind: 'error'; text: string }

const SIDE_LABEL: Record<Side, string> = {
  buyer: 'A favor del comprador',
  seller: 'A favor del vendedor',
}

interface VotePanelProps {
  order: Pick<OrderView, 'id' | 'state' | 'disputeStart'>
  account: string | undefined
  /** Reloj inyectable (segundos unix) para pruebas. */
  now?: number
}

export function VotePanel({ order, account, now }: VotePanelProps) {
  const nowSec = useNowSec(now)
  const write = useMarketWrite()
  const { wrongNetwork, pending } = write
  const { data, isLoading, isError } = useDispute(order.id, account as Address | undefined)
  const [confirming, setConfirming] = useState<Side | null>(null)
  const [confirmStale, setConfirmStale] = useState(false)
  const staleInFlight = useRef(false)
  const [notice, setNotice] = useState<Notice | null>(null)

  const staleAt = order.disputeStart + DISPUTE_TIMEOUT
  const isStale = (sec: number) => BigInt(Math.floor(sec)) >= staleAt

  if (isLoading) return <p className="text-[14px] text-[var(--muted)]">Cargando la disputa…</p>
  if (isError || !data) {
    return <p className="text-[14px]">No se pudo cargar la disputa. Inténtalo de nuevo.</p>
  }
  const { dispute, hasVoted, isArbiter } = data
  const registered = dispute.buyer !== '0x0000000000000000000000000000000000000000'
  const open = order.state === 'DISPUTED' && !dispute.resolved
  const me = account?.toLowerCase()
  const isParty = Boolean(me) && (me === dispute.buyer.toLowerCase() || me === dispute.seller.toLowerCase())
  const canVote = open && registered && Boolean(me) && (isParty || isArbiter) && !hasVoted
  const active = confirming && canVote ? confirming : null
  const staleOpen = order.state === 'DISPUTED' && !dispute.resolved
  const activeStale = confirmStale && staleOpen && isStale(nowSec)

  function finish(res: WriteResult, okText: string) {
    setConfirming(null)
    if (res.ok) setNotice({ kind: 'ok', text: okText })
    else if (res.unconfirmed) setNotice({ kind: 'unconfirmed', text: res.error })
    else setNotice({ kind: 'error', text: res.error })
  }

  async function castVote(side: Side) {
    if (wrongNetwork || pending || !canVote) return
    setNotice(null)
    const winner = side === 'buyer' ? dispute.buyer : dispute.seller
    finish(await write.vote(order.id, winner), 'Voto registrado.')
  }

  async function resolveStale() {
    if (wrongNetwork || pending || staleInFlight.current) return
    // Revalida con el reloj real justo antes de firmar.
    if (!isStale(now ?? Math.floor(Date.now() / 1000))) {
      setConfirmStale(false)
      setNotice({ kind: 'error', text: 'El plazo de 7 días aún no se cumple' })
      return
    }
    staleInFlight.current = true
    setNotice(null)
    try {
      const res = await write.resolveStaleDispute(order.id)
      setConfirmStale(false)
      finish(res, 'Disputa resuelta por plazo vencido.')
    } finally {
      staleInFlight.current = false
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="text-[14px]">
        <p className="font-medium">Votos</p>
        <p className="mt-1 font-mono">Comprador: {dispute.buyerVotes}</p>
        <p className="font-mono">Vendedor: {dispute.sellerVotes}</p>
        <p className="mt-1 text-[13px] text-[var(--muted)]">Con 2 votos iguales la disputa se resuelve.</p>
      </div>

      {dispute.resolved && (
        <p className="flex items-center gap-2 text-[14px]">
          <CheckCircleIcon size={16} /> La disputa ya fue resuelta.
        </p>
      )}

      {open && !account && (
        <p className="flex items-center gap-2 text-[14px] text-[var(--muted)]">
          <AlertIcon size={16} /> Conecta tu wallet para votar o resolver.
        </p>
      )}
      {open && account && wrongNetwork && (
        <p className="flex items-center gap-2 text-[14px]">
          <AlertIcon size={16} />
          <span>Cambia a Base Sepolia</span>
        </p>
      )}

      {open && hasVoted && (
        <p className="flex items-center gap-2 text-[14px]">
          <CheckCircleIcon size={16} /> Ya votaste en esta disputa.
        </p>
      )}

      {active ? (
        <div className="flex flex-col gap-3 border border-[var(--line)] p-4">
          <p className="font-medium text-[14px]">{`${SIDE_LABEL[active]}: Tu voto es definitivo`}</p>
          <p className="text-[14px]">
            {active === 'buyer'
              ? 'Si gana el comprador: el comprador recibe el monto menos 1% de comisión.'
              : 'Si gana el vendedor: el monto vuelve al anuncio (se lista de nuevo si el anuncio sigue activo) y solo llega a la wallet del vendedor si el anuncio está cerrado; sin comisión.'}
          </p>
          <p className="flex items-start gap-2 text-[14px] text-[var(--muted)]">
            <AlertIcon size={16} className="mt-0.5 shrink-0" />
            <span>No podrás cambiarlo ni votar de nuevo. Con 2 votos iguales los fondos se mueven de inmediato.</span>
          </p>
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => void castVote(active)} disabled={wrongNetwork || pending}>
              {pending ? 'Votando…' : 'Confirmar voto'}
            </Button>
            <Button variant="box" onClick={() => setConfirming(null)} disabled={pending}>
              Volver
            </Button>
          </div>
        </div>
      ) : (
        canVote && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-3">
              {(['buyer', 'seller'] as const).map(side => (
                <Button
                  key={side}
                  variant="box"
                  onClick={() => { setNotice(null); setConfirming(side) }}
                  disabled={wrongNetwork || pending}
                >
                  {SIDE_LABEL[side]}
                </Button>
              ))}
            </div>
            <ul className="list-disc pl-5 text-[13px] text-[var(--muted)]">
              <li>Si gana el comprador, el comprador recibe el monto menos 1% de comisión.</li>
              <li>Si gana el vendedor, el monto vuelve al anuncio (se lista de nuevo si el anuncio sigue activo) y solo llega a la wallet del vendedor si el anuncio está cerrado; sin comisión.</li>
            </ul>
          </div>
        )
      )}

      {order.state === 'DISPUTED' && !dispute.resolved && (
        <div className="flex flex-col gap-2 border-t border-[var(--line)] pt-4">
          <p className="text-[14px]">
            Resolución por plazo: <Countdown target={Number(staleAt)} now={now} />
            <span className="block text-[13px] text-[var(--muted)]">
              Disponible el {formatDate(Number(staleAt))} (7 días desde que se abrió la disputa).
            </span>
          </p>
          <p className="text-[13px] text-[var(--muted)]">
            Al resolver por plazo vencido gana el vendedor (el creador del anuncio): el monto regresa a su anuncio, sin
            comisión. Cualquier cuenta puede ejecutarlo.
          </p>
          {activeStale ? (
            <div className="flex flex-col gap-3 border border-[var(--line)] p-4">
              <p className="font-medium text-[14px]">¿Resolver la disputa por plazo vencido?</p>
              <p className="text-[14px]">Esta acción no se puede deshacer.</p>
              <p className="text-[14px]">Anula cualquier voto pendiente: aunque haya votos a favor del comprador, la disputa se cierra de inmediato.</p>
              <p className="text-[14px]">Gana el vendedor (maker): el monto vuelve al anuncio (se lista de nuevo si sigue activo) y solo llega a la wallet del vendedor si el anuncio está cerrado; sin comisión.</p>
              <div className="flex flex-wrap gap-3">
                <Button onClick={() => void resolveStale()} disabled={wrongNetwork || pending}>
                  {pending ? 'Resolviendo…' : 'Confirmar resolución por plazo vencido'}
                </Button>
                <Button variant="box" onClick={() => setConfirmStale(false)} disabled={pending}>
                  Cancelar
                </Button>
              </div>
            </div>
          ) : (
            <div>
              <Button
                variant="box"
                onClick={() => { setNotice(null); setConfirmStale(true) }}
                disabled={!isStale(nowSec) || wrongNetwork || pending || !account}
              >
                Resolver por plazo vencido
              </Button>
            </div>
          )}
        </div>
      )}

      {notice?.kind === 'ok' && (
        <p role="status" className="flex items-center gap-2 text-[14px]">
          <CheckCircleIcon size={16} /> {notice.text}
        </p>
      )}
      {notice?.kind === 'unconfirmed' && (
        <p role="status" className="flex items-center gap-2 text-[14px]">
          <AlertIcon size={16} /> {notice.text}. Revisa el estado de la disputa en unos minutos antes de repetir la acción.
        </p>
      )}
      {notice?.kind === 'error' && (
        <p role="alert" className="flex items-center gap-2 text-[14px]">
          <AlertIcon size={16} /> {notice.text}
        </p>
      )}
    </div>
  )
}
