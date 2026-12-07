'use client'
import { useState } from 'react'
import { AlertIcon, SignInIcon, SignOutIcon } from '@primer/octicons-react'
import { Button } from '@/components/ui/Button'
import { useSession } from '@/hooks/useSession'
import { shortAddress } from '@/lib/format'

function Notice({ children }: { children: string }) {
  return (
    <p className="flex items-center gap-2 text-[14px] text-[var(--muted)]">
      <AlertIcon size={16} /> {children}
    </p>
  )
}

export function SignInButton() {
  const s = useSession()
  const [error, setError] = useState<string | null>(null)

  if (s.status === 'unconfigured') return <Notice>Inicio de sesión no configurado</Notice>
  if (s.signedIn && s.sessionAddress) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-mono text-[14px]">{shortAddress(s.sessionAddress)}</span>
        <Button variant="box" disabled={s.pending} onClick={() => void s.signOut()}>
          <SignOutIcon size={16} /> Cerrar sesión
        </Button>
      </div>
    )
  }
  if (!s.isConnected) return <Notice>Conecta tu wallet para iniciar sesión</Notice>
  if (s.wrongNetwork) return <Notice>Cambia a Base Sepolia</Notice>

  async function run() {
    setError(null)
    const res = await s.signIn()
    if (!res.ok) setError(res.error)
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button disabled={s.pending || s.status === 'loading'} onClick={() => void run()}>
        <SignInIcon size={16} /> Iniciar sesión con tu wallet
      </Button>
      {error && (
        <p role="alert" className="text-[14px] text-[var(--ink)]">
          {error}
        </p>
      )}
    </div>
  )
}
