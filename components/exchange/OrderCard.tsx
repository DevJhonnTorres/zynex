'use client'
import { useReadContracts, useWriteContract, useAccount } from 'wagmi'
import { ClockIcon } from '@primer/octicons-react'
import { INSTANCE_ABI, ESTADO_LABELS, formatUSDT, shortAddr } from '@/lib/contracts'

const ESTADO_STYLE: Record<number, { color: string; borderColor: string }> = {
  0: { color: '#6b6b6b', borderColor: '#e4e4e4' },
  1: { color: '#16a34a', borderColor: '#16a34a' },
  2: { color: '#1e3a8a', borderColor: '#1e3a8a' },
  3: { color: '#b91c1c', borderColor: '#b91c1c' },
  4: { color: '#0a0a0a', borderColor: '#0a0a0a' },
  5: { color: '#6b6b6b', borderColor: '#6b6b6b' },
}

interface Props {
  address: `0x${string}`
  vendedor: `0x${string}`
  comprador: `0x${string}`
  monto: bigint
  deadline: bigint
}

export function OrderCard({ address: instancia, vendedor, comprador, monto, deadline }: Props) {
  const { address: wallet } = useAccount()
  const { writeContractAsync } = useWriteContract()

  const { data } = useReadContracts({
    contracts: [
      { address: instancia, abi: INSTANCE_ABI, functionName: 'estado' },
    ],
  })

  const estado = data?.[0]?.result as number | undefined
  const info   = estado !== undefined ? ESTADO_LABELS[estado] : null
  const now    = BigInt(Math.floor(Date.now() / 1000))
  const minLeft = deadline > now ? Number((deadline - now) / 60n) : 0

  const isVendedor  = wallet?.toLowerCase() === vendedor.toLowerCase()
  const isComprador = wallet?.toLowerCase() === comprador.toLowerCase()

  async function liberar() {
    await writeContractAsync({ address: instancia, abi: INSTANCE_ABI, functionName: 'liberarEscrow' })
  }

  async function disputar() {
    await writeContractAsync({ address: instancia, abi: INSTANCE_ABI, functionName: 'abrirDisputa' })
  }

  return (
    <div className="card-lift border border-line bg-white p-6">
      <div className="flex items-start justify-between mb-4">
        <div>
          <div className="mb-1 font-mono text-[12px] uppercase tracking-[0.2em] text-label">Orden</div>
          <div className="font-mono text-[13px] text-ink">{shortAddr(instancia)}</div>
        </div>
        {info && (
          <span
            className="border px-2.5 py-1.5 font-mono text-[12px] leading-none tracking-[0.1em]"
            style={ESTADO_STYLE[estado as number]}
          >
            {info.label.toUpperCase()}
          </span>
        )}
      </div>

      <div className="mb-4 font-display text-[30px] font-medium tracking-[-0.03em] text-ink">
        {formatUSDT(monto)} <span className="font-sans text-[15px] font-normal text-label">USDT</span>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-4">
        <div>
          <div className="mb-1 font-mono text-[12px] uppercase tracking-[0.2em] text-label">Vendedor</div>
          <div className="font-mono text-[13px] text-ink">{shortAddr(vendedor)}</div>
        </div>
        <div>
          <div className="mb-1 font-mono text-[12px] uppercase tracking-[0.2em] text-label">Comprador</div>
          <div className="font-mono text-[13px] text-ink">{shortAddr(comprador)}</div>
        </div>
      </div>

      {estado === 1 && minLeft > 0 && (
        <div className="mb-4 flex items-center gap-2 font-mono text-[13px] text-muted">
          <ClockIcon size={14} />
          {minLeft} min restantes
        </div>
      )}

      {estado === 1 && wallet && (
        <div className="flex gap-2">
          {isVendedor && (
            <button
              onClick={liberar}
              className="flex-1 border border-ink bg-ink py-2.5 font-mono text-[12px] tracking-[0.2em] text-white transition-colors duration-200 hover:bg-[#262626]"
            >
              LIBERAR
            </button>
          )}
          {(isVendedor || isComprador) && (
            <button
              onClick={disputar}
              className="flex-1 border border-ink bg-white py-2.5 font-mono text-[12px] tracking-[0.2em] text-ink transition-colors duration-200 hover:bg-ink hover:text-white"
            >
              DISPUTAR
            </button>
          )}
        </div>
      )}
    </div>
  )
}
