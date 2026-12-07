'use client'
import { useState } from 'react'
import Link from 'next/link'
import { useAccount } from 'wagmi'
import { formatUnits, parseUnits } from 'viem'
import { AlertIcon, CheckCircleIcon } from '@primer/octicons-react'
import { Button } from '@/components/ui/Button'
import { useMarketWrite } from '@/hooks/useMarketWrite'
import { useOrders } from '@/hooks/useOrders'
import { useTokenInfo } from '@/hooks/useTokenInfo'
import { MAX_FILLS, calcFee, formatCop, validateFill } from '@/lib/market'
import type { AdView } from '@/lib/reads'

type Parsed = { amount: bigint } | { error: string } | null

/** Nunca redondea: más decimales de los que soporta el token es un error. */
function parseAmount(raw: string, decimals: number): Parsed {
  const v = raw.trim().replace(',', '.')
  if (!/^\d*\.?\d*$/.test(v) || v === '' || v === '.') return null
  const frac = v.split('.')[1] ?? ''
  if (frac.length > decimals) return { error: `Máximo ${decimals} decimales` }
  try {
    return { amount: parseUnits(v, decimals) }
  } catch {
    return null
  }
}

const TERMINAL_OPEN = ['WAITING_PAYMENT', 'PAID', 'DISPUTED']

export function OpenOrderForm({ ad }: { ad: AdView }) {
  const { address } = useAccount()
  const { openOrder, wrongNetwork, pending } = useMarketWrite()
  const token = useTokenInfo(ad.token)
  const { data: myOrders } = useOrders(address)
  const [raw, setRaw] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  const isMaker = Boolean(address) && address!.toLowerCase() === ad.maker.toLowerCase()
  if (isMaker) {
    return (
      <p className="flex items-center gap-2 text-[14px] text-[var(--muted)]">
        <AlertIcon size={16} /> No puedes comprar en tu propio anuncio.
      </p>
    )
  }

  const decimals = token?.decimals
  const symbol = token?.symbol ?? ''
  const parsed = decimals === undefined ? null : parseAmount(raw, decimals)
  const amount = parsed && 'amount' in parsed ? parsed.amount : null
  const typed = raw.trim() !== ''
  const fillError =
    typed && decimals !== undefined
      ? parsed === null
        ? 'Ingresa un monto válido'
        : 'error' in parsed
          ? parsed.error
          : validateFill(ad, parsed.amount)
      : null
  const valid = amount !== null && fillError === null
  const hasOpenOrder = (myOrders ?? []).some(
    o => o.adId === ad.id && TERMINAL_OPEN.includes(o.state),
  )
  const blocked =
    ad.active === false || ad.fills >= MAX_FILLS
      ? 'Este anuncio ya no está disponible'
      : hasOpenOrder
        ? 'Ya tienes una orden abierta en este anuncio'
        : null
  const notice = !address ? 'Conecta tu wallet' : wrongNetwork ? 'Cambia a Base Sepolia' : blocked
  const canSubmit = valid && !notice && !pending && !done

  async function submit() {
    if (!canSubmit || amount === null) return
    setError(null)
    const res = await openOrder(ad.id, amount)
    if (res.ok) setDone(true)
    else setError(res.error)
  }

  const fee = valid && amount !== null ? calcFee(amount) : null

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={e => {
        e.preventDefault()
        void submit()
      }}
    >
      <label className="flex flex-col gap-2 text-[14px] text-[var(--ink)]">
        Monto a comprar {symbol && `(${symbol})`}
        <input
          inputMode="decimal"
          value={raw}
          onChange={e => {
            setRaw(e.target.value)
            setDone(false)
            setError(null)
          }}
          placeholder="0.00"
          className="rounded-none border border-[var(--line)] bg-white px-4 py-3 font-mono text-[15px] outline-none focus:border-[var(--ink)]"
        />
      </label>

      {decimals !== undefined && (
        <p className="font-mono text-[12px] text-[var(--muted)]">
          Mínimo {formatUnits(ad.minFill, decimals)} · Disponible {formatUnits(ad.remaining, decimals)} {symbol}
        </p>
      )}

      {fillError && (
        <p role="alert" className="flex items-center gap-2 text-[14px] text-[var(--ink)]">
          <AlertIcon size={16} /> {fillError}
        </p>
      )}

      {fee && amount !== null && decimals !== undefined && (
        <dl className="grid grid-cols-2 gap-y-2 border border-[var(--line)] p-4 text-[14px]">
          <dt className="text-[var(--muted)]">Total a pagar</dt>
          <dd className="text-right font-mono">$ {formatCop(ad.price, amount, decimals)} COP</dd>
          <dt className="text-[var(--muted)]">Comisión (1%)</dt>
          <dd className="text-right font-mono">{formatUnits(fee.fee, decimals)} {symbol}</dd>
          <dt className="text-[var(--muted)]">Recibes</dt>
          <dd className="text-right font-mono">{formatUnits(fee.net, decimals)} {symbol}</dd>
        </dl>
      )}

      {notice && (
        <p className="flex items-center gap-2 text-[14px] text-[var(--ink)]">
          <AlertIcon size={16} /> {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="flex items-center gap-2 text-[14px] text-[var(--ink)]">
          <AlertIcon size={16} /> {error}
        </p>
      )}

      <Button type="submit" disabled={!canSubmit}>
        {pending ? 'Abriendo orden…' : 'Abrir orden'}
      </Button>

      {done && (
        <p className="flex items-center gap-2 text-[14px] text-[var(--ink)]">
          <CheckCircleIcon size={16} />
          Orden abierta.{' '}
          <Link href="/ordenes" className="underline">
            Ver mis órdenes
          </Link>
        </p>
      )}
    </form>
  )
}
