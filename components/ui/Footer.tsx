import { Wordmark } from './Wordmark'

export function Footer() {
  return (
    <footer className="border-t border-line bg-white pb-8 pt-12">
      <div className="mx-auto max-w-[1200px] px-5 md:px-12">
        <div className="mb-10 grid grid-cols-1 gap-8 md:grid-cols-[2fr_1fr]">
          <div>
            <Wordmark size="lg" />
            <p className="mb-5 mt-3 font-mono text-[12px] uppercase tracking-[0.2em] text-label">
              by{' '}
              <a href="https://zynexlabs.tech" target="_blank" rel="noopener noreferrer" className="text-ink no-underline hover:text-blue">
                Zynex Labs
              </a>
            </p>
            <p className="max-w-[420px] text-[16px] leading-[1.7] text-muted">
              Intercambio descentralizado USDT ⇄ COP con escrow. Hoy funciona en testnet (Base Sepolia), sin dinero real.
            </p>
          </div>
        </div>
        <div className="border-t border-line pt-6 font-mono text-[12px] tracking-[0.1em] text-label">
          ZYNEX P2P · BASE SEPOLIA · USDT ⇄ COP
        </div>
      </div>
    </footer>
  )
}
