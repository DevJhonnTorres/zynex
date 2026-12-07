'use client'
import Link from 'next/link'
import { AlertIcon } from '@primer/octicons-react'
import { SignInButton } from '@/components/auth/SignInButton'
import { Card } from '@/components/ui/Card'
import { useOrderPaymentDetails } from '@/hooks/usePaymentDetails'
import { useSession } from '@/hooks/useSession'
import { paymentMethodLabel } from '@/lib/payment-methods'

const H = 'font-display text-[20px] font-medium tracking-[-0.02em]'

function SellerNoDetails() {
  return (
    <p className="mt-3 text-[15px] text-[var(--muted)]">
      Aún no has guardado tus datos de pago.{' '}
      <Link href="/mis-ads" className="underline">
        Guárdalos en Mis datos de pago
      </Link>
    </p>
  )
}

/** Datos de pago de una orden abierta: el servidor los entrega solo al comprador o al maker. */
export function PaymentDetailsPanel({
  orderId,
  role,
  adPaymentMethod,
}: {
  orderId: bigint
  role: 'Comprador' | 'Vendedor'
  /** Método de pago del anuncio (on-chain); se compara con el método de los datos guardados. */
  adPaymentMethod?: string
}) {
  const session = useSession()
  const { data, isLoading, error, missing } = useOrderPaymentDetails(orderId, session.signedIn)
  const isBuyer = role === 'Comprador'
  const title = isBuyer ? 'Datos de pago del vendedor' : 'Tus datos de pago'

  if (!session.signedIn) {
    return (
      <Card>
        <h3 className={H}>{title}</h3>
        <p className="mt-3 text-[15px] text-[var(--muted)]">Inicia sesión para ver los datos de pago</p>
        <div className="mt-4">
          <SignInButton />
        </div>
      </Card>
    )
  }

  return (
    <Card>
      <h3 className={H}>{title}</h3>
      {isLoading ? (
        <p className="mt-3 text-[15px] text-[var(--muted)]">Cargando los datos de pago…</p>
      ) : missing && !isBuyer ? (
        <SellerNoDetails />
      ) : error ? (
        <p role="alert" className="mt-3 flex items-center gap-2 text-[15px]">
          <AlertIcon size={16} /> {error}
        </p>
      ) : data ? (
        <>
          {adPaymentMethod && data.metodo.toLowerCase() !== adPaymentMethod.toLowerCase() && (
            <p role="alert" className="mt-3 flex items-start gap-2 text-[14px]">
              <AlertIcon size={16} className="mt-0.5 shrink-0" />
              <span>
                {isBuyer
                  ? `El vendedor guardó un método distinto al del anuncio (guardó ${paymentMethodLabel(data.metodo)}; el anuncio usa ${paymentMethodLabel(adPaymentMethod)}). Confirma con el vendedor antes de pagar.`
                  : `Tus datos guardados son de ${paymentMethodLabel(data.metodo)}, pero el anuncio usa ${paymentMethodLabel(adPaymentMethod)}. El comprador verá este desajuste: actualiza tus datos.`}
              </span>
            </p>
          )}
          <dl className="mt-4 grid grid-cols-2 gap-y-2 text-[14px]">
            <dt className="text-[var(--muted)]">Método</dt>
            <dd className="text-right">{paymentMethodLabel(data.metodo)}</dd>
            <dt className="text-[var(--muted)]">Titular</dt>
            <dd className="text-right">{data.titular}</dd>
            <dt className="text-[var(--muted)]">Número</dt>
            <dd className="text-right font-mono">{data.numero}</dd>
          </dl>
          {isBuyer && (
            <p className="mt-4 text-[14px] text-[var(--muted)]">Verifica que el titular coincida antes de pagar</p>
          )}
        </>
      ) : isBuyer ? (
        <p className="mt-3 text-[15px] text-[var(--muted)]">El vendedor aún no ha guardado sus datos de pago</p>
      ) : (
        <SellerNoDetails />
      )}
    </Card>
  )
}
