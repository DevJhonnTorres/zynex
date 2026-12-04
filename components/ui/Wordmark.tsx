export function Wordmark({ size = 'md' }: { size?: 'md' | 'lg' }) {
  return (
    <span
      className={`inline-flex items-baseline gap-2 font-display font-semibold tracking-[-0.04em] text-ink ${
        size === 'lg' ? 'text-[32px]' : 'text-[24px]'
      }`}
    >
      Zynex
      <span className="font-mono text-[12px] font-medium uppercase tracking-[0.25em] text-label">P2P</span>
    </span>
  )
}
