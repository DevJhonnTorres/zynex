'use client'
import { useEffect, useState } from 'react'

/** Segundos unix actuales; se actualiza cada segundo. `override` (tests) lo fija sin temporizador. */
export function useNowSec(override?: number): number {
  const [tick, setTick] = useState(() => Math.floor(Date.now() / 1000))
  useEffect(() => {
    if (override !== undefined) return
    setTick(Math.floor(Date.now() / 1000))
    const id = setInterval(() => setTick(Math.floor(Date.now() / 1000)), 1000)
    return () => clearInterval(id)
  }, [override])
  return override ?? tick
}

export function formatRemaining(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec))
  const pad = (n: number) => n.toString().padStart(2, '0')
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`
}

interface CountdownProps {
  /** Plazo en segundos unix. */
  target: number
  /** Reloj inyectable (segundos unix) para pruebas. */
  now?: number
}

export function Countdown({ target, now }: CountdownProps) {
  const current = useNowSec(now)
  const remaining = target - current
  if (remaining <= 0) return <span className="font-mono">Vencida</span>
  return <span className="font-mono tabular-nums">{formatRemaining(remaining)}</span>
}
