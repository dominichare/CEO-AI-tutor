import { NextResponse } from 'next/server'
import { env } from '@/lib/env'
import { serverDb } from '@/lib/supabase'

/** Counts the click, then opens YouTube's own subscribe prompt. */
export async function GET(request: Request) {
  const db = serverDb()
  const { data } = await db.from('youtube_connection').select('channel_id').maybeSingle()
  const from = (new URL(request.url).searchParams.get('from') ?? 'site').replace(/[^a-z-]/g, '').slice(0, 30)
  if (!data) return NextResponse.redirect(new URL('/join', env.siteUrl))
  await db.from('site_events').insert({ kind: 'subscribe_click', path: `/${from}` })
  return NextResponse.redirect(`https://www.youtube.com/channel/${data.channel_id}?sub_confirmation=1`, { headers: { 'cache-control': 'no-store' } })
}
