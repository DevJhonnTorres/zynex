import type { Metadata } from 'next'
import { SectionHeading } from '@/components/ui/SectionHeading'
import { OrdersList } from '@/components/market/OrdersList'

export const metadata: Metadata = { title: 'Mis órdenes — Zynex P2P' }

export default function OrdenesPage() {
  return (
    <section className="mx-auto max-w-[1200px] px-5 py-14 md:py-20">
      <SectionHeading level="h1" eyebrow="Mercado" title="Mis órdenes" />
      <OrdersList />
    </section>
  )
}
