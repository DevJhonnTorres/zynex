import { AlertIcon } from '@primer/octicons-react'

/** Aviso permanente (no se puede cerrar): la app opera en una red de pruebas. */
export function TestnetBanner() {
  return (
    <div
      role="note"
      className="border-b border-[var(--line)] bg-[var(--surface)] px-5 py-2 text-center text-[13px] text-[var(--ink)] md:px-12"
    >
      <span className="inline-flex items-center justify-center gap-2">
        <AlertIcon size={14} className="shrink-0" />
        <span>
          Red de pruebas (Base Sepolia): los tokens no tienen valor real. No envíes pesos reales por tokens de prueba.
        </span>
      </span>
    </div>
  )
}
