import type { Metadata } from 'next'
import { SectionHeading } from '@/components/ui/SectionHeading'
import { CreateAdForm } from '@/components/market/CreateAdForm'

export const metadata: Metadata = { title: 'Vender USDT — Zynex P2P' }

export default function VenderPage() {
  return (
    <section className="mx-auto max-w-[720px] px-5 py-14 md:py-20">
      <SectionHeading level="h1" eyebrow="Mercado" title="Publica tu anuncio" />
      <p className="-mt-6 mb-8 text-[15px] text-[var(--muted)] md:-mt-10">
        Para publicar necesitas haber iniciado sesión y guardado tus datos de pago (en Mis anuncios), con el mismo método
        que elijas en el anuncio: el comprador los ve al abrir una orden.
      </p>
      <CreateAdForm />
    </section>
  )
}
