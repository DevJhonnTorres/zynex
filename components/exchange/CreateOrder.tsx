'use client'
import { useState, useEffect } from 'react'
import { useAccount, useReadContract, useWriteContract, useWaitForTransactionReceipt } from 'wagmi'
import { baseSepolia } from 'wagmi/chains'
import { parseUnits, keccak256, encodePacked } from 'viem'
import { CONTRACTS, FACTORY_ABI, USDT_ABI } from '@/lib/contracts'

export function CreateOrder() {
  const { address } = useAccount()
  const contracts   = CONTRACTS[baseSepolia.id]

  const [comprador, setComprador] = useState('')
  const [monto,     setMonto]     = useState('')
  const [duracion,  setDuracion]  = useState('30')
  const [step,      setStep]      = useState<'idle' | 'approving' | 'creating' | 'done'>('idle')
  const [txHash,    setTxHash]    = useState<`0x${string}` | undefined>()

  const montoWei = monto ? parseUnits(monto, 6) : 0n

  const { data: allowance, refetch: refetchAllowance } = useReadContract({
    address:      contracts.MockUSDT,
    abi:          USDT_ABI,
    functionName: 'allowance',
    args:         address ? [address, contracts.EscrowFactory] : undefined,
    query:        { enabled: !!address },
  })

  const { data: feeBps } = useReadContract({
    address:      contracts.EscrowFactory,
    abi:          FACTORY_ABI,
    functionName: 'feeBps',
  })

  const { writeContractAsync } = useWriteContract()

  const { data: receipt } = useWaitForTransactionReceipt({
    hash:  txHash,
    query: { enabled: !!txHash },
  })

  // Cuando la tx se mina, avanzar al siguiente paso
  useEffect(() => {
    if (!receipt) return
    if (step === 'approving') {
      refetchAllowance()   // recargar allowance para que aparezca el botón "CREAR ORDEN"
      setStep('idle')
      setTxHash(undefined)
    } else if (step === 'creating') {
      setStep('done')
      setTxHash(undefined)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [receipt])

  const needsApproval = allowance !== undefined && montoWei > 0n && allowance < montoWei

  async function handleApprove() {
    if (!address) return
    setStep('approving')
    try {
      const hash = await writeContractAsync({
        address:      contracts.MockUSDT,
        abi:          USDT_ABI,
        functionName: 'approve',
        args:         [contracts.EscrowFactory, montoWei],
      })
      setTxHash(hash)
    } catch (e) {
      console.error(e)
      setStep('idle')
    }
  }

  async function handleCreate() {
    if (!address || !comprador) return
    setStep('creating')
    try {
      const refPago = keccak256(encodePacked(
        ['address', 'uint256'],
        [address, BigInt(Date.now())]
      ))
      const hash = await writeContractAsync({
        address:      contracts.EscrowFactory,
        abi:          FACTORY_ABI,
        functionName: 'crearOrden',
        args:         [
          comprador as `0x${string}`,
          montoWei,
          refPago,
          BigInt(parseInt(duracion) * 60),
        ],
      })
      setTxHash(hash)
      // NO setStep('done') aquí — esperar a que se mine (useEffect de receipt)
    } catch (e) {
      console.error(e)
      setStep('idle')
    }
  }

  const fee           = feeBps && montoWei > 0n ? (montoWei * feeBps) / 10000n : 0n
  const montoComprador = montoWei > 0n ? montoWei - fee : 0n

  return (
    <div className="border border-line bg-white p-6">
      <div className="mb-5 font-mono text-[12px] uppercase tracking-[0.25em] text-label">VENDER USDT</div>

      <div className="space-y-4">
        <div>
          <label className="mb-2 block font-mono text-[12px] uppercase tracking-[0.2em] text-label">COMPRADOR</label>
          <input
            type="text"
            placeholder="0x..."
            value={comprador}
            onChange={e => setComprador(e.target.value)}
            className="w-full rounded-none border border-line bg-white px-3 py-3 font-mono text-[14px] text-ink placeholder:text-dim focus:border-ink focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-2 block font-mono text-[12px] uppercase tracking-[0.2em] text-label">MONTO USDT</label>
          <input
            type="number"
            placeholder="100.00"
            value={monto}
            onChange={e => setMonto(e.target.value)}
            min="1"
            step="0.01"
            className="w-full rounded-none border border-line bg-white px-3 py-3 font-mono text-[14px] text-ink placeholder:text-dim focus:border-ink focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-2 block font-mono text-[12px] uppercase tracking-[0.2em] text-label">TIEMPO LÍMITE (min)</label>
          <select
            value={duracion}
            onChange={e => setDuracion(e.target.value)}
            className="w-full rounded-none border border-line bg-white px-3 py-3 font-mono text-[14px] text-ink placeholder:text-dim focus:border-ink focus:outline-none"
          >
            <option value="30">30 minutos</option>
            <option value="60">60 minutos</option>
            <option value="120">2 horas</option>
          </select>
        </div>

        {montoWei > 0n && (
          <div className="space-y-2 border border-line bg-surface p-4">
            <div className="flex justify-between font-mono text-[13px]">
              <span className="text-label">Monto escrow</span>
              <span className="text-ink">{(Number(montoWei) / 1e6).toFixed(2)} USDT</span>
            </div>
            <div className="flex justify-between font-mono text-[13px]">
              <span className="text-label">Fee protocolo ({feeBps ? Number(feeBps) / 100 : 0}%)</span>
              <span className="text-ink">-{(Number(fee) / 1e6).toFixed(2)} USDT</span>
            </div>
            <div className="flex justify-between border-t border-line pt-2 font-mono text-[14px]">
              <span className="text-label">Comprador recibe</span>
              <span className="font-semibold text-ink">{(Number(montoComprador) / 1e6).toFixed(2)} USDT</span>
            </div>
          </div>
        )}

        {!address ? (
          <div className="py-3 text-center font-mono text-[13px] text-label">
            Conecta tu wallet para continuar
          </div>
        ) : step === 'done' ? (
          <div className="border border-ok bg-white p-4">
            <p className="mb-1 font-mono text-[13px] text-ok">Orden creada exitosamente</p>
            <p className="font-mono text-[12px] text-label">
              El comprador tiene {duracion} minutos para transferir
            </p>
            <button
              onClick={() => { setStep('idle'); setMonto(''); setComprador('') }}
              className="mt-3 w-full border border-ink bg-white py-3 font-mono text-[12px] tracking-[0.2em] text-ink transition-colors duration-200 hover:bg-ink hover:text-white"
            >
              NUEVA ORDEN
            </button>
          </div>
        ) : needsApproval ? (
          <button
            onClick={handleApprove}
            disabled={step === 'approving' || !monto}
            className="w-full border border-ink bg-white py-3.5 font-mono text-[12px] tracking-[0.2em] text-ink transition-colors duration-200 hover:bg-ink hover:text-white disabled:pointer-events-none disabled:opacity-40"
          >
            {step === 'approving' ? 'ESPERANDO CONFIRMACIÓN...' : `APROBAR ${monto || '0'} USDT`}
          </button>
        ) : (
          <button
            onClick={handleCreate}
            disabled={step === 'creating' || !monto || !comprador}
            className="w-full border border-ink bg-ink py-3.5 font-mono text-[12px] font-semibold tracking-[0.2em] text-white transition-colors duration-200 hover:border-[#262626] hover:bg-[#262626] disabled:pointer-events-none disabled:opacity-40"
          >
            {step === 'creating' ? 'ESPERANDO CONFIRMACIÓN...' : 'CREAR ORDEN'}
          </button>
        )}
      </div>
    </div>
  )
}
