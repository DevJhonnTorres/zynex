'use client'
import { useState } from 'react'
import { formatUnits } from 'viem'
import { ChevronDownIcon, ChevronUpIcon } from '@primer/octicons-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { OpenOrderForm } from '@/components/market/OpenOrderForm'
import { useTokenInfo } from '@/hooks/useTokenInfo'
import { shortAddress } from '@/lib/format'
import { MAX_FILLS, formatCop } from '@/lib/market'
import { paymentMethodLabel } from '@/lib/payment-methods'
import type { AdView } from '@/lib/reads'

function formatWindow(seconds: number): string {
  const min = Math.round(seconds / 60)
  if (min < 60) return `${min} min`
  const h = min / 60
  return `${Number.isInteger(h) ? h : h.toFixed(1)} h`
}

export function AdCard({ ad }: { ad: AdView }) {
  const token = useTokenInfo(ad.token)
  const [open, setOpen] = useState(false)
  const decimals = token?.decimals
  const symbol = token?.symbol ?? '…'

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-[12px] text-[var(--muted)]">{shortAddress(ad.maker)}</p>
          <p className="mt-1 font-display text-[28px] font-medium tracking-[-0.03em]">
            {decimals !== undefined ? `$ ${formatCop(ad.price, 10n ** BigInt(decimals), decimals)} COP` : '…'}
            <span className="text-[14px] text-[var(--muted)]"> / {symbol}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge>{paymentMethodLabel(ad.paymentMethod)}</Badge>
          <Badge>Pago en {formatWindow(ad.paymentWindow)}</Badge>
          <Badge>Compras {ad.fills}/{MAX_FILLS}</Badge>
        </div>
      </div>
      <p className="mt-4 text-[14px] text-[var(--muted)]">
        Disponible:{' '}
        <span className="font-mono text-[var(--ink)]">
          {decimals !== undefined ? formatUnits(ad.remaining, decimals) : '…'} {symbol}
        </span>
      </p>
      <div className="mt-5">
        <Button variant="box" onClick={() => setOpen(o => !o)}>
          {open ? 'Cerrar' : 'Comprar'}
          {open ? <ChevronUpIcon size={16} /> : <ChevronDownIcon size={16} />}
        </Button>
      </div>
      {open && (
        <div className="mt-5 border-t border-[var(--line)] pt-5">
          <OpenOrderForm ad={ad} />
        </div>
      )}
    </Card>
  )
}
