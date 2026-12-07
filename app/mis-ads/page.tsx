import type { Metadata } from 'next'
import { SectionHeading } from '@/components/ui/SectionHeading'
import { MyAdsList } from '@/components/market/MyAdsList'
import { PaymentDetailsForm } from '@/components/market/PaymentDetailsForm'

export const metadata: Metadata = { title: 'Mis anuncios — Zynex P2P' }

export default function MisAdsPage() {
  return (
    <section className="mx-auto max-w-[1200px] px-5 py-14 md:py-20">
      <SectionHeading level="h1" eyebrow="Mercado" title="Mis anuncios" />
      <MyAdsList />
      <PaymentDetailsForm />
    </section>
  )
}
