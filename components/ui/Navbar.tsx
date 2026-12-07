'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { ConnectButton } from '@rainbow-me/rainbowkit'
import { NAV_LINKS } from '@/lib/nav'
import { ThreeBarsIcon, XIcon } from '@primer/octicons-react'

export function Navbar() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    setOpen(false)
  }, [pathname])

  const isActive = (href: string) => pathname === href || pathname.startsWith(href + '/')

  return (
    <header className="sticky top-0 z-50 border-b border-[var(--line)] bg-white">
      <div className="mx-auto flex h-[72px] max-w-[1200px] items-center justify-between px-5 md:px-12">
        <Link
          href="/"
          className="font-display text-[18px] font-semibold tracking-[-0.02em] text-[var(--ink)] no-underline"
          aria-label="Zynex P2P, inicio"
        >
          ZYNEX P2P
        </Link>

        <nav className="hidden items-center gap-9 md:flex" aria-label="Principal">
          {NAV_LINKS.map(link => {
            const active = isActive(link.href)
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`relative py-1 text-[15px] no-underline transition-colors duration-200 ${
                  active ? 'text-[var(--ink)]' : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                {link.label}
                {active && <span className="absolute -bottom-0.5 left-0 right-0 h-px bg-[var(--ink)]" />}
              </Link>
            )
          })}
          <ConnectButton showBalance={false} chainStatus="icon" accountStatus="address" label="Conectar billetera" />
        </nav>

        <button
          type="button"
          className="flex h-11 w-11 items-center justify-center border border-[var(--line)] text-[var(--ink)] md:hidden"
          aria-label={open ? 'Cerrar menú' : 'Abrir menú'}
          aria-expanded={open}
          aria-controls="mobile-menu"
          onClick={() => setOpen(o => !o)}
        >
          {open ? <XIcon size={18} /> : <ThreeBarsIcon size={18} />}
        </button>
      </div>

      <div
        id="mobile-menu"
        className={`overflow-hidden border-[var(--line)] bg-white transition-[max-height,opacity] duration-300 md:hidden ${
          open ? 'max-h-[460px] border-t opacity-100' : 'max-h-0 opacity-0'
        }`}
        aria-hidden={!open}
        inert={!open}
      >
        <nav className="flex flex-col" aria-label="Móvil">
          {NAV_LINKS.map(link => (
            <Link
              key={link.href}
              href={link.href}
              tabIndex={open ? 0 : -1}
              className={`border-b border-[var(--line)] px-5 py-4 font-display text-[22px] tracking-[-0.02em] text-[var(--ink)] no-underline hover:bg-[var(--surface)] ${
                isActive(link.href) ? 'bg-[var(--surface)]' : ''
              }`}
            >
              {link.label}
            </Link>
          ))}
          <div className="p-5">
            <ConnectButton showBalance={false} chainStatus="icon" accountStatus="address" label="Conectar billetera" />
          </div>
        </nav>
      </div>
    </header>
  )
}
