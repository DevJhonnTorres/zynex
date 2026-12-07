import type { Metadata } from 'next'
import { SectionHeading } from '@/components/ui/SectionHeading'
import { CreateAdForm } from '@/components/market/CreateAdForm'

export const metadata: Metadata = { title: 'Vender USDT — Zynex P2P' }

export default function VenderPage() {
  return (
    <section className="mx-auto max-w-[720px] px-5 py-14 md:py-20">
      <SectionHeading eyebrow="Mercado" title="Publica tu anuncio" />
      <CreateAdForm />
    </section>
  )
}
