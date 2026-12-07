'use client'
import { useState } from 'react'
import Link from 'next/link'
import { useAccount } from 'wagmi'
import { formatUnits, stringToHex, type Address } from 'viem'
import { AlertIcon, CheckCircleIcon } from '@primer/octicons-react'
import { SignInButton } from '@/components/auth/SignInButton'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { useAllowedTokens } from '@/hooks/useAllowedTokens'
import { useMarketWrite } from '@/hooks/useMarketWrite'
import { useMyPaymentDetails } from '@/hooks/usePaymentDetails'
import { useSession } from '@/hooks/useSession'
import { useTokenInfo } from '@/hooks/useTokenInfo'
import { useTokenPosition } from '@/hooks/useTokenPosition'
import { parseAmount } from '@/lib/amount'
import { isConfigured } from '@/lib/config'
import { formatCop } from '@/lib/market'
import { PAYMENT_METHODS, paymentMethodLabel } from '@/lib/payment-methods'

/** El contrato guarda el precio en COP con 6 decimales por token entero. */
const PRICE_DECIMALS = 6
const FIAT_COP = stringToHex('COP', { size: 3 })
const MIN_WINDOW_SECONDS = 10 * 60
const MAX_WINDOW_SECONDS = 48 * 60 * 60
const WINDOW_ERROR = 'La ventana de pago debe estar entre 10 minutos y 48 horas'

type Unit = 'minutos' | 'horas'
const UNIT_SECONDS: Record<Unit, number> = { minutos: 60, horas: 3600 }

const THOUSANDS_HINT = 'Escribe el precio sin separador de miles, p. ej. 4000'
/** "4.000" / "1.250.000": un punto de miles, no un decimal. */
const DOT_THOUSANDS = /^\d{1,3}(\.\d{3})+$/

/** Precio COP (escala 1e6) para mostrar: miles con punto y coma decimal sin ceros sobrantes. */
function formatPriceCop(priceE6: bigint): string {
  const whole = (priceE6 / 1_000_000n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  const frac = (priceE6 % 1_000_000n).toString().padStart(6, '0').replace(/0+$/, '')
  return frac ? `${whole},${frac}` : whole
}

const inputCls =
  'rounded-none border border-[var(--line)] bg-white px-4 py-3 font-mono text-[15px] outline-none focus:border-[var(--ink)]'

/** Entero positivo en minutos u horas -> segundos; `null` si no es un entero o queda fuera de rango. */
function parseWindow(raw: string, unit: Unit): number | null {
  const v = raw.trim()
  if (!/^\d{1,6}$/.test(v)) return null
  const seconds = Number(v) * UNIT_SECONDS[unit]
  return seconds >= MIN_WINDOW_SECONDS && seconds <= MAX_WINDOW_SECONDS ? seconds : null
}

function TokenOption({ token }: { token: Address }) {
  const info = useTokenInfo(token)
  return <option value={token}>{info?.symbol ?? token}</option>
}

function Alert({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="flex items-center gap-2 text-[14px] text-[var(--ink)]">
      <AlertIcon size={16} /> {children}
    </p>
  )
}

export function CreateAdForm() {
  const { address } = useAccount()
  const { createAd, approve, wrongNetwork, pending } = useMarketWrite()
  const { data: allowedTokens, isLoading: loadingTokens, isError: tokensError } = useAllowedTokens()
  const session = useSession()
  const myDetails = useMyPaymentDetails(session.signedIn)

  const [tokenSel, setTokenSel] = useState('')
  const [qtyRaw, setQtyRaw] = useState('')
  const [priceRaw, setPriceRaw] = useState('')
  const [methodId, setMethodId] = useState<string>(PAYMENT_METHODS[0].id)
  const [windowRaw, setWindowRaw] = useState('30')
  const [unit, setUnit] = useState<Unit>('minutos')
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  // Solo un token que el contrato permite (la lista viene de la cadena).
  const token = (allowedTokens ?? []).find(t => t.toLowerCase() === tokenSel.toLowerCase())
  const tokenInfo = useTokenInfo(token)
  const { data: position } = useTokenPosition(token, address)

  if (!isConfigured()) {
    return (
      <Card>
        <p className="flex items-center gap-2 text-[15px]">
          <AlertIcon size={16} />
          La aplicación aún no está configurada: faltan la dirección del mercado, la del módulo de disputas y el bloque de despliegue. Vuelve pronto.
        </p>
      </Card>
    )
  }

  const decimals = tokenInfo?.decimals
  const symbol = tokenInfo?.symbol ?? ''

  const qty = decimals === undefined ? null : parseAmount(qtyRaw, decimals)
  const qtyTyped = qtyRaw.trim() !== ''
  const amount = qty && 'amount' in qty ? qty.amount : null
  const qtyError =
    !qtyTyped || decimals === undefined
      ? null
      : qty === null
        ? 'Ingresa una cantidad válida'
        : 'error' in qty
          ? qty.error
          : qty.amount <= 0n
            ? 'Ingresa una cantidad mayor a cero'
            : position && qty.amount > position.balance
              ? `Saldo insuficiente: tienes ${formatUnits(position.balance, decimals)} ${symbol}`
              : null
  const qtyOk =
    amount !== null && amount > 0n && qtyError === null && position !== undefined

  const price = parseAmount(priceRaw, PRICE_DECIMALS)
  const priceTyped = priceRaw.trim() !== ''
  const priceE6 = price && 'amount' in price ? price.amount : null
  const priceError = !priceTyped
    ? null
    : DOT_THOUSANDS.test(priceRaw.trim())
      ? THOUSANDS_HINT
      : price === null
      ? 'Ingresa un precio válido'
      : 'error' in price
        ? price.error
        : price.amount <= 0n
          ? 'Ingresa un precio mayor a cero'
          : null
  const priceOk =
    priceE6 !== null && priceE6 > 0n && !DOT_THOUSANDS.test(priceRaw.trim())

  const readBack =
    amount !== null && amount > 0n && priceOk && priceE6 !== null && decimals !== undefined
      ? `Venderás ${formatUnits(amount, decimals)} ${symbol} a $${formatPriceCop(priceE6)} COP por ${symbol} = $${formatCop(priceE6, amount, decimals)} COP en total`
      : null

  const windowSeconds = parseWindow(windowRaw, unit)
  const windowError = windowSeconds === null ? WINDOW_ERROR : null

  // Los datos de pago se guardan por dirección y el anuncio lleva un método on-chain: deben coincidir.
  const payment: 'ok' | 'signin' | 'loading' | 'error' | 'missing' | 'mismatch' = !session.signedIn
    ? 'signin'
    : myDetails.isLoading
      ? 'loading'
      : myDetails.error
        ? 'error'
        : !myDetails.data
          ? 'missing'
          : myDetails.data.metodo.toLowerCase() !== methodId.toLowerCase()
            ? 'mismatch'
            : 'ok'
  const paymentBlocked = payment !== 'ok'

  const notice = !address
    ? 'Conecta tu wallet'
    : wrongNetwork
      ? 'Cambia a Base Sepolia'
      : null

  const needsApprove =
    token !== undefined && amount !== null && amount > 0n && position !== undefined && position.allowance < amount

  const baseReady = !notice && !paymentBlocked && !pending && !done && token !== undefined && qtyOk && priceOk
  const canApprove = baseReady && needsApprove
  const canPublish =
    baseReady && !needsApprove && windowSeconds !== null && position !== undefined

  async function doApprove() {
    if (!canApprove || token === undefined || amount === null) return
    setError(null)
    setInfo(null)
    // Exactamente la cantidad a publicar: nunca una aprobación ilimitada.
    const res = await approve(token, amount)
    if (res.ok) setInfo('Aprobación confirmada. Ya puedes publicar.')
    else setError(res.error)
  }

  async function doPublish() {
    if (!canPublish || token === undefined || amount === null || priceE6 === null || windowSeconds === null) return
    setError(null)
    setInfo(null)
    const res = await createAd(
      token,
      amount,
      FIAT_COP,
      priceE6,
      methodId as `0x${string}`,
      windowSeconds,
    )
    if (res.ok) setDone(true)
    else setError(res.error)
  }

  function edited() {
    setDone(false)
    setError(null)
    setInfo(null)
  }

  const noTokens = !loadingTokens && !tokensError && (allowedTokens ?? []).length === 0

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={e => {
        e.preventDefault()
        void doPublish()
      }}
    >
      <label className="flex flex-col gap-2 text-[14px] text-[var(--ink)]">
        Token
        <select
          value={tokenSel}
          onChange={e => {
            setTokenSel(e.target.value)
            edited()
          }}
          className={inputCls}
        >
          <option value="">Selecciona un token</option>
          {(allowedTokens ?? []).map(t => (
            <TokenOption key={t} token={t} />
          ))}
        </select>
      </label>
      {loadingTokens && <p className="text-[14px] text-[var(--muted)]">Cargando tokens permitidos…</p>}
      {tokensError && <Alert>No se pudieron cargar los tokens permitidos. Inténtalo de nuevo.</Alert>}
      {noTokens && <Alert>No hay tokens permitidos por ahora.</Alert>}

      {token && decimals !== undefined && position && (
        <div className="flex flex-col gap-1 font-mono text-[12px] text-[var(--muted)]">
          <p>Saldo: {formatUnits(position.balance, decimals)} {symbol}</p>
          <p>Aprobado para el mercado: {formatUnits(position.allowance, decimals)} {symbol}</p>
        </div>
      )}

      <label className="flex flex-col gap-2 text-[14px] text-[var(--ink)]">
        Cantidad {symbol && `(${symbol})`}
        <input
          inputMode="decimal"
          value={qtyRaw}
          onChange={e => {
            setQtyRaw(e.target.value)
            edited()
          }}
          placeholder="0.00"
          className={inputCls}
        />
      </label>
      {qtyError && <Alert>{qtyError}</Alert>}

      <label className="flex flex-col gap-2 text-[14px] text-[var(--ink)]">
        Precio en COP por {symbol || 'token'}
        <input
          inputMode="decimal"
          value={priceRaw}
          onChange={e => {
            setPriceRaw(e.target.value)
            edited()
          }}
          placeholder="4000"
          className={inputCls}
        />
      </label>
      {priceError && <Alert>{priceError}</Alert>}
      {readBack && <p className="text-[14px] text-[var(--ink)]">{readBack}</p>}

      <label className="flex flex-col gap-2 text-[14px] text-[var(--ink)]">
        Método de pago
        <select
          value={methodId}
          onChange={e => {
            setMethodId(e.target.value)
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

      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-2 text-[14px] text-[var(--ink)]">
          Ventana de pago
          <input
            inputMode="numeric"
            value={windowRaw}
            onChange={e => {
              setWindowRaw(e.target.value)
              edited()
            }}
            className={`${inputCls} w-32`}
          />
        </label>
        <label className="flex flex-col gap-2 text-[14px] text-[var(--ink)]">
          Unidad
          <select
            value={unit}
            onChange={e => {
              setUnit(e.target.value as Unit)
              edited()
            }}
            className={inputCls}
          >
            <option value="minutos">minutos</option>
            <option value="horas">horas</option>
          </select>
        </label>
      </div>
      {windowError && <Alert>{windowError}</Alert>}

      {payment === 'signin' && (
        <div className="flex flex-col items-start gap-3 border border-[var(--line)] p-4">
          <Alert>Debes iniciar sesión y guardar tus datos de pago antes de publicar un anuncio.</Alert>
          <SignInButton />
        </div>
      )}
      {payment === 'loading' && <p className="text-[14px] text-[var(--muted)]">Cargando tus datos de pago…</p>}
      {payment === 'error' && <Alert>{myDetails.error}</Alert>}
      {payment === 'missing' && (
        <Alert>
          No tienes datos de pago guardados: el comprador no sabría dónde pagarte.{' '}
          <Link href="/mis-ads" className="underline">
            Mis datos de pago
          </Link>
        </Alert>
      )}
      {payment === 'mismatch' && myDetails.data && (
        <Alert>
          Tus datos de pago guardados son de {paymentMethodLabel(myDetails.data.metodo)}, pero este anuncio usa{' '}
          {paymentMethodLabel(methodId)}. Cambia el método del anuncio o actualiza tus datos en{' '}
          <Link href="/mis-ads" className="underline">
            Mis datos de pago
          </Link>
          .
        </Alert>
      )}

      {notice && (
        <p className="flex items-center gap-2 text-[14px] text-[var(--ink)]">
          <AlertIcon size={16} /> {notice}
        </p>
      )}
      {error && <Alert>{error}</Alert>}
      {info && (
        <p className="flex items-center gap-2 text-[14px] text-[var(--ink)]">
          <CheckCircleIcon size={16} /> {info}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        {needsApprove && (
          <Button variant="secondary" onClick={() => void doApprove()} disabled={!canApprove}>
            {pending ? 'Procesando…' : `Aprobar ${amount !== null && decimals !== undefined ? formatUnits(amount, decimals) : ''} ${symbol}`.trim()}
          </Button>
        )}
        <Button type="submit" disabled={!canPublish}>
          {pending && !needsApprove ? 'Publicando…' : 'Publicar anuncio'}
        </Button>
      </div>
      {needsApprove && (
        <p className="text-[13px] text-[var(--muted)]">
          Paso 1: aprueba exactamente la cantidad a publicar. Paso 2: publica el anuncio.
        </p>
      )}

      {done && (
        <p className="flex items-center gap-2 text-[14px] text-[var(--ink)]">
          <CheckCircleIcon size={16} />
          Anuncio publicado.{' '}
          <Link href="/mis-ads" className="underline">
            Ver mis anuncios
          </Link>
        </p>
      )}
    </form>
  )
}
