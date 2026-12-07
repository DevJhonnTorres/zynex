import type { Metadata } from 'next'
import localFont from 'next/font/local'
import { Space_Grotesk, Inter } from 'next/font/google'
import { Web3Provider } from '@/components/providers/Web3Provider'
import { Navbar } from '@/components/ui/Navbar'
import { Footer } from '@/components/ui/Footer'
import { TestnetBanner } from '@/components/ui/TestnetBanner'
import './globals.css'

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700'],
  variable: '--font-space-grotesk',
  display: 'swap',
})
const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' })
const geistMono = localFont({
  src: './fonts/GeistMonoVF.woff',
  variable: '--font-geist-mono',
  weight: '100 900',
})

export const metadata: Metadata = {
  title: 'Zynex P2P — Compra y vende USDT con COP',
  description: 'Mercado P2P de USDT con pesos colombianos (Nequi, Bancolombia, Daviplata). Los fondos quedan en un contrato de escrow. Beta en Base Sepolia.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className={`${spaceGrotesk.variable} ${inter.variable} ${geistMono.variable} antialiased`}>
        <Web3Provider>
          <div className="flex min-h-screen flex-col">
            <TestnetBanner />
            <Navbar />
            <main className="flex-1">{children}</main>
            <Footer />
          </div>
        </Web3Provider>
      </body>
    </html>
  )
}
