import { randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'
import { configured, env } from '@/lib/env'
import { requireAdmin } from '@/lib/guard'
import { consentUrl } from '@/lib/youtube'

export async function POST() {
  await requireAdmin()
  if (!configured.youtube) return NextResponse.redirect(new URL('/studio/settings', env.siteUrl), 303)
  const state = randomBytes(24).toString('base64url')
  const res = NextResponse.redirect(consentUrl(state), 303)
  res.cookies.set('yt-state', state, { httpOnly: true, sameSite: 'lax', secure: env.siteUrl.startsWith('https'), maxAge: 600, path: '/api/youtube' })
  return res
}
