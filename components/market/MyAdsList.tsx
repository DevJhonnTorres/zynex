'use client'
import { useState } from 'react'
import { useAccount } from 'wagmi'
import { formatUnits } from 'viem'
import { AlertIcon } from '@primer/octicons-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { useMyAds } from '@/hooks/useAds'
import { useMarketWrite } from '@/hooks/useMarketWrite'
import { useTokenInfo } from '@/hooks/useTokenInfo'
import { isConfigured } from '@/lib/config'
import { MAX_FILLS, formatCop } from '@/lib/market'
import { paymentMethodLabel } from '@/lib/payment-methods'
import type { AdView } from '@/lib/reads'

type AdStatus = 'Activo' | 'Cerrado' | 'Agotado'

function adStatus(ad: AdView): AdStatus {
  if (!ad.active) return 'Cerrado'
  return ad.remaining === 0n ? 'Agotado' : 'Activo'
}

function MyAdCard({ ad }: { ad: AdView }) {
  const token = useTokenInfo(ad.token)
  const { closeAd, wrongNetwork, pending } = useMarketWrite()
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const decimals = token?.decimals
  const symbol = token?.symbol ?? '…'
  const status = adStatus(ad)

  async function confirm() {
    if (status !== 'Activo' || wrongNetwork || pending) return
    setError(null)
    const res = await closeAd(ad.id)
    if (res.ok) setConfirming(false)
    else setError(res.error)
  }

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-[12px] text-[var(--muted)]">Anuncio #{ad.id.toString()}</p>
          <p className="mt-1 font-display text-[28px] font-medium tracking-[-0.03em]">
            {decimals !== undefined ? `$ ${formatCop(ad.price, 10n ** BigInt(decimals), decimals)} COP` : '…'}
            <span className="text-[14px] text-[var(--muted)]"> / {symbol}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge tone={status === 'Activo' ? 'live' : 'neutral'}>{status}</Badge>
          <Badge>{paymentMethodLabel(ad.paymentMethod)}</Badge>
          <Badge>Compras {ad.fills}/{MAX_FILLS}</Badge>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-y-2 text-[14px]">
        <dt className="text-[var(--muted)]">Total publicado</dt>
        <dd className="text-right font-mono">
          {decimals !== undefined ? formatUnits(ad.total, decimals) : '…'} {symbol}
        </dd>
        <dt className="text-[var(--muted)]">Disponible</dt>
        <dd className="text-right font-mono">
          {decimals !== undefined ? formatUnits(ad.remaining, decimals) : '…'} {symbol}
        </dd>
      </dl>

      {status === 'Activo' && (
        <div className="mt-5 border-t border-[var(--line)] pt-5">
          {!confirming ? (
            <Button variant="box" onClick={() => setConfirming(true)}>
              Cerrar anuncio
            </Button>
          ) : (
            <div className="flex flex-col gap-3">
              <p className="flex items-center gap-2 text-[14px] text-[var(--ink)]">
                <AlertIcon size={16} />
                Lo reservado por órdenes abiertas no se libera hasta que terminen. El saldo disponible
                vuelve a tu wallet al cerrar.
              </p>
              {wrongNetwork && <p className="text-[14px] text-[var(--ink)]">Cambia a Base Sepolia</p>}
              <div className="flex flex-wrap gap-3">
                <Button onClick={() => void confirm()} disabled={wrongNetwork || pending}>
                  {pending ? 'Cerrando…' : 'Confirmar cierre'}
                </Button>
                <Button
                  variant="box"
                  onClick={() => {
                    setConfirming(false)
                    setError(null)
                  }}
                  disabled={pending}
                >
                  Cancelar
                </Button>
              </div>
            </div>
          )}
          {error && (
            <p role="alert" className="mt-3 flex items-center gap-2 text-[14px] text-[var(--ink)]">
              <AlertIcon size={16} /> {error}
            </p>
          )}
        </div>
      )}
    </Card>
  )
}

export function MyAdsList() {
  const { address } = useAccount()
  const { data: ads, isLoading, isError } = useMyAds(address)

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
          <AlertIcon size={16} /> Conecta tu wallet para ver tus anuncios.
        </p>
      </Card>
    )
  }

  const sorted = [...(ads ?? [])].sort((a, b) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0))
  return (
    <div className="flex flex-col gap-4">
      {isLoading && <p className="text-[15px] text-[var(--muted)]">Cargando tus anuncios…</p>}
      {isError && <p className="text-[15px]">No se pudieron cargar tus anuncios. Inténtalo de nuevo.</p>}
      {!isLoading && !isError && sorted.length === 0 && (
        <EmptyState
          image="empty-ads"
          alt="Estantes de almacén con cajas, aún sin anuncios"
          title="Aún no has publicado anuncios"
          description="Publica uno para vender cripto a cambio de pesos colombianos."
          action={{ label: 'Publicar un anuncio', href: '/vender' }}
        />
      )}
      {sorted.map(ad => (
        <MyAdCard key={ad.id.toString()} ad={ad} />
      ))}
    </div>
  )
}
