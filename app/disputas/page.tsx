import type { Metadata } from 'next'
import { SectionHeading } from '@/components/ui/SectionHeading'
import { DisputesList } from '@/components/market/DisputesList'

export const metadata: Metadata = { title: 'Disputas — Zynex P2P' }

export default function DisputasPage() {
  return (
    <section className="mx-auto max-w-[1200px] px-5 py-14 md:py-20">
      <SectionHeading level="h1" eyebrow="Mercado" title="Disputas" />
      <DisputesList />
    </section>
  )
}
