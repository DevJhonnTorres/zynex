import type { Metadata } from 'next'
import { SectionHeading } from '@/components/ui/SectionHeading'
import { BuyList } from '@/components/market/BuyList'

export const metadata: Metadata = { title: 'Comprar USDT — Zynex P2P' }

export default function ComprarPage() {
  return (
    <section className="mx-auto max-w-[1200px] px-5 py-14 md:py-20">
      <SectionHeading level="h1" eyebrow="Mercado" title="Compra USDT con COP" />
      <BuyList />
    </section>
  )
}
