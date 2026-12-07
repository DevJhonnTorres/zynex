import type { NextRequest } from 'next/server'
import { json, notConfigured, unauthorized } from '@/lib/api'
import { getSession, getSessionSecret } from '@/lib/session'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const secret = getSessionSecret()
  if (!secret) return notConfigured()
  const session = getSession(req, secret)
  if (!session) return unauthorized()
  return json({ address: session.address })
}
