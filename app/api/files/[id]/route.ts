import { NextResponse } from 'next/server'
import { env } from '@/lib/env'
import { getViewer, serverDb, userDb } from '@/lib/supabase'

/** Row level security decides whether this person can see the row, and so whether they get the file. */
export async function GET(_: Request, { params }: RouteContext<'/api/files/[id]'>) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response('Not found', { status: 404 })
  const db = await userDb(), viewer = await getViewer()
  const { data: r } = await db.from('resources').select('id, title, url, storage_path').eq('id', id).maybeSingle()
  if (!r) return NextResponse.redirect(new URL(viewer ? '/members' : '/join', env.siteUrl))
  let target = r.url as string | null
  if (r.storage_path) {
    const { data, error } = await db.storage.from('resources').createSignedUrl(r.storage_path, 60, { download: r.storage_path.split('/').at(-1) })
    if (error) return new Response('That file is missing. Please tell us.', { status: 404 })
    target = data.signedUrl
  }
  if (!target) return new Response('Not found', { status: 404 })
  if (viewer) await db.rpc('record_my_event', { p_kind: 'resource_opened', p_detail: { title: r.title } })
  await serverDb().from('site_events').insert({ kind: 'resource_opened', path: `/api/files/${id}` })
  return NextResponse.redirect(target, { headers: { 'cache-control': 'no-store' } })
}
