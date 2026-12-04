'use client'
import { ConnectButton } from '@rainbow-me/rainbowkit'
import { useReadContract }  from 'wagmi'
import { baseSepolia }      from 'wagmi/chains'
import { CONTRACTS, USDT_ABI, formatUSDT } from '@/lib/contracts'
import { useAccount }       from 'wagmi'
import { Wordmark }         from './Wordmark'

export function Navbar() {
  const { address } = useAccount()
  const usdt = CONTRACTS[baseSepolia.id].MockUSDT

  const { data: balance } = useReadContract({
    address: usdt,
    abi:     USDT_ABI,
    functionName: 'balanceOf',
    args:    address ? [address] : undefined,
    query:   { enabled: !!address },
  })

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-white">
      <div className="mx-auto flex h-[84px] max-w-[1200px] items-center justify-between gap-3 px-5 md:px-12">
        <div className="flex items-center gap-5">
          <Wordmark />
          <span className="hidden border border-line px-2.5 py-1.5 font-mono text-[12px] uppercase leading-none tracking-[0.2em] text-label sm:inline-block">
            Base Sepolia
          </span>
        </div>

        <div className="flex items-center gap-4">
          {address && balance !== undefined && (
            <div className="hidden font-mono text-[13px] text-label sm:block">
              <span className="uppercase tracking-[0.2em]">USDT </span>
              <span className="text-ink">{formatUSDT(balance)}</span>
            </div>
          )}
          <ConnectButton
            chainStatus="none"
            showBalance={false}
            accountStatus="address"
          />
        </div>
      </div>
    </header>
  )
}
