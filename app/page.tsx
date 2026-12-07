import { Hero } from '@/components/home/Hero'
import { HowItWorks } from '@/components/home/HowItWorks'
import { Security } from '@/components/home/Security'
import { FinalCta } from '@/components/home/FinalCta'

export default function Home() {
  return (
    <>
      <Hero />
      <HowItWorks />
      <Security />
      <FinalCta />
    </>
  )
}
