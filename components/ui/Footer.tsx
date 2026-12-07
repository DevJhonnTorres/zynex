import Link from 'next/link'
import { NAV_LINKS } from '@/lib/nav'

const colTitle = 'mb-5 text-[12px] uppercase tracking-[0.25em] text-[var(--label)]'
const colText = 'block py-1.5 text-[15px] text-[var(--muted)]'
const colLink =
  'block py-1.5 text-[15px] text-[var(--muted)] no-underline transition-colors duration-200 hover:text-[var(--ink)]'

export function Footer() {
  return (
    <footer className="relative border-t border-[var(--line)] bg-white px-5 pb-8 pt-16 md:px-12">
      <div className="mx-auto max-w-[1200px]">
        <div className="mb-14 grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr] lg:gap-12">
          <div>
            <Link
              href="/"
              className="mb-6 inline-block font-display text-[22px] font-semibold tracking-[-0.02em] text-[var(--ink)] no-underline"
              aria-label="Zynex P2P, inicio"
            >
              ZYNEX P2P
            </Link>
            <p className="max-w-[340px] text-[16px] leading-[1.7] text-[var(--muted)]">
              Mercado P2P de USDT con pesos colombianos. Los fondos quedan en custodia del contrato hasta que el vendedor confirma el pago o se resuelve una disputa.
            </p>
          </div>

          <div>
            <div className={colTitle}>Navegación</div>
            {NAV_LINKS.map(link => (
              <Link key={link.href} href={link.href} className={colLink}>
                {link.label}
              </Link>
            ))}
          </div>

          <div>
            <div className={colTitle}>Cómo funciona</div>
            <span className={colText}>Escrow en contrato</span>
            <span className={colText}>Pago por Nequi</span>
            <span className={colText}>Disputas con árbitro (2 de 3 votos)</span>
          </div>

          <div>
            <div className={colTitle}>Red</div>
            <span className={colText}>Base Sepolia (testnet)</span>
            <span className={colText}>Comisión 1%</span>
          </div>
        </div>

        <div className="border-t border-[var(--line)] pt-6 font-mono text-[12px] tracking-[0.1em] text-[var(--label)]">
          © {new Date().getFullYear()} ZYNEX P2P · COLOMBIA
        </div>
      </div>
    </footer>
  )
}
