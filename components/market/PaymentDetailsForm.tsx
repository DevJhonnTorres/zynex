'use client'
import { useEffect, useState } from 'react'
import { SignInButton } from '@/components/auth/SignInButton'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { useMyPaymentDetails, useSavePaymentDetails } from '@/hooks/usePaymentDetails'
import { useSession } from '@/hooks/useSession'
import { PAYMENT_METHODS } from '@/lib/payment-methods'

const inputCls =
  'rounded-none border border-[var(--line)] bg-white px-4 py-3 font-mono text-[15px] outline-none focus:border-[var(--ink)]'
const H = 'font-display text-[20px] font-medium tracking-[-0.02em]'

/** Sale del formulario con sesión: se monta con `key` = dirección, así nada de otra cuenta sobrevive. */
export function PaymentDetailsForm() {
  const session = useSession()
  if (!session.signedIn) {
    return (
      <Card className="mt-10">
        <h3 className={H}>Mis datos de pago</h3>
        <p className="mt-3 text-[15px] text-[var(--muted)]">
          Inicia sesión para guardar los datos con los que recibirás pagos. Solo el comprador de una orden abierta podrá verlos.
        </p>
        <div className="mt-4">
          <SignInButton />
        </div>
      </Card>
    )
  }
  return <PaymentDetailsFormInner key={session.sessionAddress} />
}

function PaymentDetailsFormInner() {
  const mine = useMyPaymentDetails(true)
  const { save, pending } = useSavePaymentDetails()
  const [metodo, setMetodo] = useState<string>(PAYMENT_METHODS[0].id)
  const [titular, setTitular] = useState('')
  const [numero, setNumero] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const stored = mine.data
  useEffect(() => {
    if (stored) {
      setMetodo(stored.metodo)
      setTitular(stored.titular)
      setNumero(stored.numero)
    }
  }, [stored])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (pending) return
    setError(null)
    setSaved(false)
    const res = await save({ metodo, titular: titular.trim(), numero: numero.trim() })
    if (res.ok) setSaved(true)
    else setError(res.error)
  }

  const edited = () => setSaved(false)

  return (
    <Card className="mt-10">
      <h3 className={H}>Mis datos de pago</h3>
      <p className="mt-2 text-[14px] text-[var(--muted)]">
        Solo el comprador de una orden abierta de tus anuncios podrá verlos.
      </p>
      {mine.error && (
        <p role="alert" className="mt-3 text-[14px]">
          {mine.error}
        </p>
      )}
      <form onSubmit={submit} className="mt-5 flex max-w-[480px] flex-col gap-4">
        <label className="flex flex-col gap-2 text-[14px] text-[var(--ink)]">
          Método de pago
          <select
            value={metodo}
            onChange={e => {
              setMetodo(e.target.value)
              edited()
            }}
            className={inputCls}
          >
            {PAYMENT_METHODS.map(m => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-2 text-[14px] text-[var(--ink)]">
          Titular
          <input
            value={titular}
            maxLength={80}
            onChange={e => {
              setTitular(e.target.value)
              edited()
            }}
            className={inputCls}
          />
        </label>
        <label className="flex flex-col gap-2 text-[14px] text-[var(--ink)]">
          Número
          <input
            value={numero}
            maxLength={40}
            onChange={e => {
              setNumero(e.target.value)
              edited()
            }}
            className={inputCls}
          />
        </label>
        {error && (
          <p role="alert" className="text-[14px]">
            {error}
          </p>
        )}
        {saved && <p className="text-[14px] text-[var(--ok)]">Datos guardados</p>}
        <div>
          <Button type="submit" disabled={pending}>
            Guardar
          </Button>
        </div>
      </form>
    </Card>
  )
}
