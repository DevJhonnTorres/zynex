import type { NextRequest } from 'next/server'
import { allowedDomains, json, notConfigured, originAllowed } from '@/lib/api'
import { SESSION_COOKIE, getSessionSecret, sessionCookieOptions } from '@/lib/session'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  if (!getSessionSecret() || !allowedDomains(req)) return notConfigured()
  if (!originAllowed(req)) return json({ error: 'origen no permitido' }, 403)
  const res = json({ ok: true })
  res.cookies.set(SESSION_COOKIE, '', sessionCookieOptions(0))
  return res
}
