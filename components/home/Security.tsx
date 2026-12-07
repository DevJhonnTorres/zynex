import { LawIcon, LockIcon, ShieldCheckIcon } from '@primer/octicons-react'
import { Card } from '@/components/ui/Card'
import { SectionHeading } from '@/components/ui/SectionHeading'

const ITEMS = [
  {
    Icon: LockIcon,
    title: 'Escrow en contrato',
    text: 'Los fondos del vendedor quedan en el contrato mientras dura la orden; no pasan por una cuenta de Zynex.',
  },
  {
    Icon: LawIcon,
    title: 'Disputas con árbitro (2 de 3 votos)',
    text: 'Si comprador y vendedor no se ponen de acuerdo, solo una orden pagada puede disputarse: el vendedor en cualquier momento y el comprador tras la ventana de confirmación de 4 horas. Se resuelve por votación de 2 de 3.',
  },
  {
    Icon: ShieldCheckIcon,
    title: 'Comisión del 1% en el contrato',
    text: 'Comisión fijada en 1% dentro del contrato; se descuenta solo cuando los fondos llegan al comprador.',
  },
]

export function Security() {
  return (
    <section aria-label="Seguridad" className="border-y border-[var(--line)] bg-[var(--surface)]">
      <div className="mx-auto max-w-[1200px] px-5 py-20 md:px-12 md:py-28">
        <SectionHeading number="02" eyebrow="Seguridad" title={<>Reglas claras, <em>en el contrato.</em></>} />
        <div className="grid gap-6 md:grid-cols-3">
          {ITEMS.map(({ Icon, title, text }) => (
            <Card key={title} hover>
              <Icon size={24} />
              <h3 className="mt-5 font-display text-[22px] font-medium tracking-[-0.02em]">{title}</h3>
              <p className="mt-3 text-[15px] text-[var(--muted)]">{text}</p>
            </Card>
          ))}
        </div>
        <p className="mt-8 text-[13px] text-[var(--label)]">
          Zynex está en beta sobre una red de pruebas. No uses fondos que no puedas perder.
        </p>
      </div>
    </section>
  )
}
