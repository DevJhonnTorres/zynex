import { Illustration } from '@/components/ui/Illustration'
import { SectionHeading } from '@/components/ui/SectionHeading'
import type { IllustrationName } from '@/lib/illustrations'

const STEPS: { n: string; title: string; image: IllustrationName; alt: string; text: string }[] = [
  {
    n: '1',
    title: 'Publica',
    image: 'step-publish',
    alt: 'Contrato con firma y pluma',
    text: 'El vendedor publica un anuncio con su precio en COP y deposita la cripto en el contrato.',
  },
  {
    n: '2',
    title: 'Negocia',
    image: 'step-negotiate',
    alt: 'Dos personas dándose la mano',
    text: 'El comprador abre una orden y paga en pesos fuera de la cadena (Nequi, Bancolombia o Daviplata) dentro del plazo del anuncio.',
  },
  {
    n: '3',
    title: 'Recibe',
    image: 'step-receive',
    alt: 'Teléfono con una app bancaria',
    text: 'El vendedor confirma el pago y el contrato libera los fondos al comprador, descontando la comisión del 1%.',
  },
]

export function HowItWorks() {
  return (
    <section aria-label="Cómo funciona" className="mx-auto max-w-[1200px] px-5 py-20 md:px-12 md:py-28">
      <SectionHeading number="01" eyebrow="Cómo funciona" title={<>Tres pasos, <em>sin vueltas.</em></>} />
      <ol className="grid gap-6 md:grid-cols-3">
        {STEPS.map(s => (
          <li key={s.title} className="flex flex-col gap-4 border border-[var(--line)] bg-white p-6 md:p-7">
            <div className="flex h-[160px] items-center justify-center">
              <Illustration name={s.image} alt={s.alt} className="max-h-[160px] w-auto" />
            </div>
            <span className="font-mono text-[12px] tracking-[0.1em] text-[var(--label)]">Paso {s.n}</span>
            <h3 className="font-display text-[26px] font-medium tracking-[-0.03em]">{s.title}</h3>
            <p className="text-[15px] text-[var(--muted)]">{s.text}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}
