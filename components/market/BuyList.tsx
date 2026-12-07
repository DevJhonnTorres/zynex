'use client'
import { useMemo, useState } from 'react'
import { AlertIcon } from '@primer/octicons-react'
import { AdCard } from '@/components/market/AdCard'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { useAds } from '@/hooks/useAds'
import { useTokenInfo } from '@/hooks/useTokenInfo'
import { isConfigured } from '@/lib/config'
import type { AdView } from '@/lib/reads'

function TokenOption({ token }: { token: AdView['token'] }) {
  const info = useTokenInfo(token)
  return <option value={token}>{info?.symbol ?? token}</option>
}

/** Precio por token entero en COP (el contrato guarda COP con 6 decimales). */
function copPerToken(price: bigint): number {
  return Number(price) / 1_000_000
}

const inputCls =
  'rounded-none border border-[var(--line)] bg-white px-3 py-2 font-mono text-[14px] outline-none focus:border-[var(--ink)]'

export function BuyList() {
  const { data: ads, isLoading, isError } = useAds()
  const [token, setToken] = useState('')
  const [min, setMin] = useState('')
  const [max, setMax] = useState('')

  const tokens = useMemo(() => [...new Set((ads ?? []).map(a => a.token))], [ads])
  const filtered = useMemo(() => {
    const lo = min.trim() === '' ? null : Number(min)
    const hi = max.trim() === '' ? null : Number(max)
    return (ads ?? []).filter(a => {
      if (token && a.token !== token) return false
      const p = copPerToken(a.price)
      if (lo !== null && !Number.isNaN(lo) && p < lo) return false
      if (hi !== null && !Number.isNaN(hi) && p > hi) return false
      return true
    })
  }, [ads, token, min, max])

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

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1 text-[13px] text-[var(--muted)]">
          Token
          <select value={token} onChange={e => setToken(e.target.value)} className={inputCls}>
            <option value="">Todos</option>
            {tokens.map(t => (
              <TokenOption key={t} token={t} />
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-[13px] text-[var(--muted)]">
          Precio mínimo (COP)
          <input inputMode="decimal" value={min} onChange={e => setMin(e.target.value)} className={`${inputCls} w-36`} />
        </label>
        <label className="flex flex-col gap-1 text-[13px] text-[var(--muted)]">
          Precio máximo (COP)
          <input inputMode="decimal" value={max} onChange={e => setMax(e.target.value)} className={`${inputCls} w-36`} />
        </label>
      </div>

      {isLoading && <p className="text-[15px] text-[var(--muted)]">Cargando anuncios…</p>}
      {isError && <p className="text-[15px]">No se pudieron cargar los anuncios. Inténtalo de nuevo.</p>}
      {!isLoading && !isError && filtered.length === 0 && (ads ?? []).length > 0 && (
        <div className="flex flex-col items-center gap-4 border border-dashed border-[var(--line)] px-6 py-10 text-center">
          <h2 className="font-display text-[24px] font-medium tracking-[-0.03em]">Ningún anuncio coincide con los filtros</h2>
          <Button
            variant="secondary"
            onClick={() => {
              setToken('')
              setMin('')
              setMax('')
            }}
          >
            Limpiar filtros
          </Button>
        </div>
      )}
      {!isLoading && !isError && (ads ?? []).length === 0 && (
        <EmptyState
          image="empty-ads"
          alt="Estantes de almacén con cajas, aún sin anuncios"
          title="Aún no hay anuncios"
          description="Cuando alguien publique un anuncio de venta lo verás aquí."
          action={{ label: 'Publicar un anuncio', href: '/vender' }}
        />
      )}
      <div className="flex flex-col gap-4">
        {filtered.map(ad => (
          <AdCard key={ad.id.toString()} ad={ad} />
        ))}
      </div>
    </div>
  )
}
