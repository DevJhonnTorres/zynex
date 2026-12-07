import type { NextRequest } from 'next/server'
import { json, notConfigured, originAllowed, unauthorized } from '@/lib/api'
import { isConfigured } from '@/lib/config'
import { getPaymentStore, parsePaymentDetails } from '@/lib/db'
import { parseOrderId } from '@/lib/order-id'
import { publicClient } from '@/hooks/publicClient'
import { fetchAd, fetchOrder } from '@/lib/reads'
import { getSession, getSessionSecret } from '@/lib/session'

export const dynamic = 'force-dynamic'

const MAX_BODY = 2048
// Estados en los que el comprador/maker pueden ver los datos de pago del maker.
const OPEN_STATES = new Set(['WAITING_PAYMENT', 'PAID', 'DISPUTED'])

// Nunca se registran los datos de pago: solo mensajes genéricos.
const storeError = () => json({ error: 'error del servidor' }, 500)

export async function GET(req: NextRequest) {
  const secret = getSessionSecret()
  if (!secret) return notConfigured()
  const session = getSession(req, secret)
  if (!session) return unauthorized()
  const me = session.address.toLowerCase()

  const params = req.nextUrl.searchParams
  if (!params.has('orderId')) {
    const store = getPaymentStore()
    if (!store) return notConfigured()
    try {
      return json({ details: await store.get(me) })
    } catch {
      return storeError()
    }
  }

  const orderId = parseOrderId(params.get('orderId') ?? '')
  if (orderId === undefined) return json({ error: 'orderId inválido' }, 400)
  if (!isConfigured()) return notConfigured()
  const store = getPaymentStore()
  if (!store) return notConfigured()

  // El estado, el comprador y el maker salen SIEMPRE de la cadena, nunca del cliente.
  let order, ad
  try {
    order = await fetchOrder(publicClient, orderId)
    if (order.state === 'NONE') return json({ error: 'orden no encontrada' }, 404)
    ad = await fetchAd(publicClient, order.adId)
  } catch {
    return json({ error: 'no se pudo consultar la cadena' }, 502)
  }

  const isBuyer = me === order.buyer.toLowerCase()
  const isMaker = me === ad.maker.toLowerCase()
  if (!isBuyer && !isMaker) return json({ error: 'prohibido' }, 403)
  if (!OPEN_STATES.has(order.state)) return json({ error: 'la orden ya no está abierta' }, 403)

  try {
    const details = await store.get(ad.maker.toLowerCase())
    if (!details) return json({ error: 'el vendedor aún no guardó sus datos de pago' }, 404)
    return json({ details })
  } catch {
    return storeError()
  }
}

export async function PUT(req: NextRequest) {
  const secret = getSessionSecret()
  if (!secret) return notConfigured()
  const session = getSession(req, secret)
  if (!session) return unauthorized()
  if (!originAllowed(req)) return json({ error: 'origen no permitido' }, 403)

  let body: unknown
  try {
    const text = await req.text()
    if (text.length > MAX_BODY) return json({ error: 'solicitud demasiado grande' }, 400)
    body = JSON.parse(text)
  } catch {
    return json({ error: 'solicitud inválida' }, 400)
  }
  const parsed = parsePaymentDetails(body)
  if (!parsed.ok) return json({ error: parsed.error }, 400)

  const store = getPaymentStore()
  if (!store) return notConfigured()
  try {
    // Siempre la dirección de la SESIÓN; jamás una del cuerpo.
    await store.put(session.address.toLowerCase(), parsed.value)
    return json({ details: parsed.value })
  } catch {
    return storeError()
  }
}
