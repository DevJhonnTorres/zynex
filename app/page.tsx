import { Navbar }      from '@/components/ui/Navbar'
import { Footer }      from '@/components/ui/Footer'
import { Reveal }      from '@/components/ui/Reveal'
import { OrderBook }   from '@/components/exchange/OrderBook'
import { CreateOrder } from '@/components/exchange/CreateOrder'
import { MintUsdt }    from '@/components/exchange/MintUsdt'

const eyebrow = 'mb-4 flex items-center gap-3 font-mono text-[12px] uppercase tracking-[0.25em] text-label'

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />

      {/* Stats bar */}
      <div className="border-b border-line bg-surface">
        <div className="mx-auto flex min-h-11 max-w-[1200px] flex-wrap items-center gap-x-8 gap-y-1 px-5 py-2 md:px-12">
          <div className="font-mono text-[12px] uppercase tracking-[0.2em] text-ink">
            <span className="text-label">Red </span>Base Sepolia
          </div>
          <div className="font-mono text-[12px] uppercase tracking-[0.2em] text-ink">
            <span className="text-label">Token </span>USDT (mock)
          </div>
          <div className="font-mono text-[12px] uppercase tracking-[0.2em] text-ink">
            <span className="text-label">Fee </span>5%
          </div>
          <div className="md:ml-auto">
            <MintUsdt />
          </div>
        </div>
      </div>

      {/* Main layout */}
      <main className="relative flex-1">
        <div className="bg-grid pointer-events-none absolute inset-x-0 top-0 h-[420px]" aria-hidden="true" />
        <div className="relative mx-auto grid w-full max-w-[1200px] grid-cols-1 gap-10 px-5 py-14 md:px-12 md:py-20 lg:grid-cols-[1fr_380px] lg:gap-12">

          {/* Left — order book */}
          <Reveal>
            <div className="mb-8 flex items-end justify-between gap-4">
              <div>
                <div className={eyebrow}>
                  <span className="tracking-[0.1em] text-ink">01</span>
                  <span className="h-px w-8 bg-ink" aria-hidden="true" />
                  <span>Órdenes</span>
                </div>
                <h1 className="font-display text-[clamp(32px,4.6vw,56px)] font-medium leading-[1.04] tracking-[-0.04em] text-ink">
                  Mercado <em>P2P</em>
                </h1>
              </div>
              <div className="hidden font-mono text-[12px] tracking-[0.1em] text-label sm:block">
                Actualiza cada 15s
              </div>
            </div>
            <OrderBook />
          </Reveal>

          {/* Right — create order */}
          <Reveal delay={100} className="space-y-6">
            <div>
              <div className={eyebrow}>
                <span className="tracking-[0.1em] text-ink">02</span>
                <span className="h-px w-8 bg-ink" aria-hidden="true" />
                <span>Vender</span>
              </div>
              <h2 className="font-display text-[clamp(28px,3vw,36px)] font-medium leading-[1.05] tracking-[-0.04em] text-ink">
                Nueva <em>orden</em>
              </h2>
            </div>
            <CreateOrder />

            {/* Info box */}
            <div className="border border-line bg-surface p-6">
              <div className="mb-4 font-mono text-[12px] uppercase tracking-[0.25em] text-label">Cómo funciona</div>
              <div className="space-y-4">
                {[
                  ['01', 'Vendedor deposita USDT en escrow vía smart contract'],
                  ['02', 'Comprador transfiere COP por Nequi con el ID de orden'],
                  ['03', 'Agente verifica el pago y libera el USDT automáticamente'],
                  ['04', 'Sin custodia — el contrato es el árbitro'],
                ].map(([num, txt]) => (
                  <div key={num} className="flex gap-3">
                    <span className="mt-0.5 shrink-0 font-mono text-[12px] tracking-[0.1em] text-ink">{num}</span>
                    <span className="text-[15px] leading-[1.6] text-muted">{txt}</span>
                  </div>
                ))}
              </div>
            </div>
          </Reveal>
        </div>
      </main>

      <Footer />
    </div>
  )
}
