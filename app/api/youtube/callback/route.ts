import { NextResponse, type NextRequest } from 'next/server'
import { env } from '@/lib/env'
import { sameSecret } from '@/lib/crypto'
import { requireAdmin } from '@/lib/guard'
import { connect, syncYouTube } from '@/lib/youtube'

export async function GET(request: NextRequest) {
  await requireAdmin()
  const q = request.nextUrl.searchParams, expected = request.cookies.get('yt-state')?.value
  const back = (key: string, message: string) => {
    const url = new URL('/studio/settings', env.siteUrl)
    url.searchParams.set(key, message)
    const res = NextResponse.redirect(url)
    res.cookies.set('yt-state', '', { maxAge: 0, path: '/api/youtube' })
    return res
  }
  if (q.get('error')) return back('problem', 'Google was not given permission, so nothing changed.')
  if (!expected || !sameSecret(q.get('state') ?? '', expected) || !q.get('code')) return back('problem', 'That connection attempt had expired. Please start again.')
  try {
    await connect(q.get('code')!)
  } catch (e) {
    return back('problem', e instanceof Error ? e.message : 'The channel could not be connected.')
  }
  await syncYouTube().catch(() => {}) // a first sync problem is shown on the settings page
  return back('done', 'Your channel is connected.')
}
