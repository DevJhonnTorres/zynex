import 'server-only'
import { PAYMENT_METHODS } from '@/lib/payment-methods'

export interface PaymentDetails {
  /** id (keccak256 del nombre) de uno de PAYMENT_METHODS, en minúsculas. */
  metodo: string
  titular: string
  numero: string
}

export interface PaymentStore {
  get(address: string): Promise<PaymentDetails | null>
  put(address: string, details: PaymentDetails): Promise<void>
}

// Controles, formato invisible (bidi, ancho cero, BOM), uso privado, sin asignar y separadores de línea/párrafo.
const CONTROL_RE = /[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Zl}\p{Zp}]/u

type Parsed = { ok: true; value: PaymentDetails } | { ok: false; error: string }

function clean(v: unknown, min: number, max: number): string | null {
  if (typeof v !== 'string') return null
  const t = v.normalize('NFC').trim()
  if (t.length < min || t.length > max || CONTROL_RE.test(t)) return null
  return t
}

/** Valida y normaliza la entrada del cliente. Ignora cualquier campo extra (p. ej. `address`). */
export function parsePaymentDetails(input: unknown): Parsed {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, error: 'datos inválidos' }
  const { metodo, titular, numero } = input as Record<string, unknown>
  const method =
    typeof metodo === 'string' ? PAYMENT_METHODS.find(m => m.id.toLowerCase() === metodo.toLowerCase()) : undefined
  if (!method) return { ok: false, error: 'método de pago no permitido' }
  const t = clean(titular, 2, 80)
  if (t === null) return { ok: false, error: 'el titular debe tener entre 2 y 80 caracteres' }
  const n = clean(numero, 4, 40)
  if (n === null) return { ok: false, error: 'el número debe tener entre 4 y 40 caracteres' }
  return { ok: true, value: { metodo: method.id.toLowerCase(), titular: t, numero: n } }
}

export function createMemoryStore(): PaymentStore {
  const map = new Map<string, PaymentDetails>()
  return {
    async get(address) {
      const v = map.get(address.toLowerCase())
      return v ? { ...v } : null
    },
    async put(address, details) {
      map.set(address.toLowerCase(), { ...details })
    },
  }
}

const ADDRESS_RE = /^0x[0-9a-f]{40}$/

/**
 * Supabase vía PostgREST con la service key (solo servidor). La tabla tiene RLS activo
 * y NINGUNA política pública: solo esta clave puede leer/escribir (ver docs/payment-details.sql).
 */
export function createSupabaseStore(url: string, serviceKey: string): PaymentStore {
  const base = `${url.replace(/\/+$/, '')}/rest/v1/payment_details`
  const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` }
  const key = (address: string) => {
    const a = address.toLowerCase()
    if (!ADDRESS_RE.test(a)) throw new Error('dirección inválida')
    return a
  }
  return {
    async get(address) {
      const res = await fetch(`${base}?address=eq.${key(address)}&select=metodo,titular,numero&limit=1`, {
        headers,
        cache: 'no-store',
      })
      if (!res.ok) throw new Error(`supabase get ${res.status}`)
      const rows = (await res.json()) as PaymentDetails[]
      const r = rows[0]
      return r ? { metodo: r.metodo, titular: r.titular, numero: r.numero } : null
    },
    async put(address, d) {
      const res = await fetch(`${base}?on_conflict=address`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({
          address: key(address),
          metodo: d.metodo,
          titular: d.titular,
          numero: d.numero,
          updated_at: new Date().toISOString(),
        }),
        cache: 'no-store',
      })
      if (!res.ok) throw new Error(`supabase put ${res.status}`)
    },
  }
}

const g = globalThis as unknown as { __zynexPaymentStore?: PaymentStore }

/**
 * Supabase si hay `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`. Sin ellas: en producción devuelve `null`
 * (las rutas responden 503; un mapa en memoria por instancia perdería datos y daría 404 en otras instancias);
 * fuera de producción, memoria (solo desarrollo).
 */
export function getPaymentStore(): PaymentStore | null {
  if (g.__zynexPaymentStore) return g.__zynexPaymentStore
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (url && key) {
    g.__zynexPaymentStore = createSupabaseStore(url, key)
  } else if (process.env.NODE_ENV === 'production') {
    return null
  } else {
    console.warn(
      '[payment-details] SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY no configuradas: usando almacén EN MEMORIA ' +
        '(solo desarrollo; los datos se pierden al reiniciar).',
    )
    g.__zynexPaymentStore = createMemoryStore()
  }
  return g.__zynexPaymentStore
}
