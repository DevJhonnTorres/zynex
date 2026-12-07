import { Button } from '@/components/ui/Button'
import { Illustration } from '@/components/ui/Illustration'
import type { IllustrationName } from '@/lib/illustrations'

interface EmptyStateProps {
  image: Extract<IllustrationName, 'empty-ads' | 'empty-orders'>
  alt: string
  title: string
  description?: string
  action?: { label: string; href: string }
}

export function EmptyState({ image, alt, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-5 border border-dashed border-[var(--line)] px-6 py-12 text-center">
      <Illustration name={image} alt={alt} className="w-[180px] md:w-[220px]" />
      <h3 className="font-display text-[24px] font-medium tracking-[-0.03em]">{title}</h3>
      {description && <p className="max-w-[460px] text-[15px] text-[var(--muted)]">{description}</p>}
      {action && (
        <Button variant="secondary" href={action.href}>
          {action.label}
        </Button>
      )}
    </div>
  )
}
