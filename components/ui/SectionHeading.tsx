import type { ReactNode } from 'react'

interface SectionHeadingProps {
  eyebrow: string
  number?: string
  title: ReactNode
  className?: string
}

export function SectionHeading({ eyebrow, number, title, className = '' }: SectionHeadingProps) {
  return (
    <div className={`mb-10 md:mb-14 ${className}`}>
      <div className="max-w-[720px]">
        <div className="mb-5 flex items-center gap-3 text-[12px] uppercase tracking-[0.25em] text-[var(--label)]">
          {number && <span className="font-mono tracking-[0.1em] text-[var(--ink)]">{number}</span>}
          {number && <span className="h-px w-8 bg-[var(--ink)]" aria-hidden="true" />}
          <span>{eyebrow}</span>
        </div>
        <h2 className="font-display text-[clamp(36px,5vw,64px)] font-medium leading-[1.02] tracking-[-0.04em] text-[var(--ink)]">
          {title}
        </h2>
      </div>
    </div>
  )
}
