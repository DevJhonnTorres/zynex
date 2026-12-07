import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Illustration } from '@/components/ui/Illustration'

export function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="bg-grid absolute inset-0" aria-hidden="true" />
      <div className="relative mx-auto grid max-w-[1200px] items-center gap-10 px-5 py-16 md:grid-cols-[1.4fr_1fr] md:px-12 md:py-24">
        <div>
          <div className="load-in mb-6 text-[12px] uppercase tracking-[0.25em] text-[var(--label)]">
            Mercado P2P · USDT con pesos colombianos
          </div>
          <h1 className="load-in" style={{ '--d': '80ms' } as React.CSSProperties}>
            Compra y vende cripto, <em>con escrow en contrato.</em>
          </h1>
          <p
            className="load-in mt-6 max-w-[560px] text-[17px] text-[var(--muted)]"
            style={{ '--d': '160ms' } as React.CSSProperties}
          >
            Publica un anuncio o toma uno existente. El vendedor deposita la cripto en un contrato, tú pagas en pesos
            por Nequi, Bancolombia o Daviplata, y el contrato libera los fondos cuando el pago se confirma.
          </p>
          <div className="load-in mt-8 flex flex-wrap gap-3" style={{ '--d': '240ms' } as React.CSSProperties}>
            <Button href="/comprar" size="lg">
              Comprar
            </Button>
            <Button href="/vender" variant="secondary" size="lg">
              Vender
            </Button>
          </div>
          <div className="load-in mt-6" style={{ '--d': '320ms' } as React.CSSProperties}>
            <Badge tone="live">Beta en Base Sepolia (red de pruebas) · comisión 1%</Badge>
          </div>
        </div>
        <div className="load-in flex justify-center md:justify-end" style={{ '--d': '200ms' } as React.CSSProperties}>
          <Illustration
            name="hero-crypto"
            alt="Moneda junto a un gráfico de velas con una flecha ascendente"
            preload
            className="w-[300px] md:w-[400px]"
          />
        </div>
      </div>
    </section>
  )
}
