import type { NextRequest } from 'next/server'
import { json, notConfigured } from '@/lib/api'
import { issueNonce } from '@/lib/nonce'
import { getSessionSecret } from '@/lib/session'

export const dynamic = 'force-dynamic'

export async function GET(_req: NextRequest) {
  if (!getSessionSecret()) return notConfigured()
  return json({ nonce: issueNonce() })
}
