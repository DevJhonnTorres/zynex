import { Button } from '@/components/ui/Button'

export function FinalCta() {
  return (
    <section className="bg-[var(--ink)] text-white">
      <div className="mx-auto max-w-[1200px] px-5 py-20 text-center md:px-12 md:py-28">
        <h2 className="font-display text-[clamp(36px,5vw,64px)] font-medium leading-[1.02] tracking-[-0.04em]">
          Empieza a operar <em>entre personas.</em>
        </h2>
        <p className="mx-auto mt-5 max-w-[520px] text-[16px] text-white/70">
          Conecta tu wallet, elige un anuncio o publica el tuyo.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button href="/comprar" size="lg" className="!border-white !bg-white !text-[var(--ink)] hover:!bg-[var(--line)] focus-visible:!outline-white">
            Comprar
          </Button>
          <Button href="/vender" variant="secondary" size="lg" className="!border-white !bg-transparent !text-white hover:!bg-white hover:!text-[var(--ink)] focus-visible:!outline-white">
            Vender
          </Button>
        </div>
      </div>
    </section>
  )
}
