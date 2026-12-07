import type { Metadata } from 'next'
import { SectionHeading } from '@/components/ui/SectionHeading'
import { OrderDetail } from '@/components/market/OrderDetail'

export const metadata: Metadata = { title: 'Orden — Zynex P2P' }

export default async function OrdenPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return (
    <section className="mx-auto max-w-[1200px] px-5 py-14 md:py-20">
      <SectionHeading level="h1" eyebrow="Mercado" title="Detalle de la orden" />
      <OrderDetail rawId={id} />
    </section>
  )
}
