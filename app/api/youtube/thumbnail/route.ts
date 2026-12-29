import { z } from 'zod'
import { env } from '@/lib/env'
import { getViewer, serverDb } from '@/lib/supabase'
import { setThumbnail } from '@/lib/youtube'

export async function POST(request: Request) {
  if (request.headers.get('origin') !== new URL(env.siteUrl).origin || !(await getViewer())?.staff) return Response.json({ error: 'Staff only' }, { status: 403 })
  const id = z.uuid().safeParse(new URL(request.url).searchParams.get('video')), type = request.headers.get('content-type') ?? ''
  if (!id.success || !['image/jpeg', 'image/png'].includes(type)) return Response.json({ error: 'Choose a JPG or PNG picture.' }, { status: 400 })
  const image = await request.arrayBuffer()
  if (!image.byteLength || image.byteLength > 4_000_000) return Response.json({ error: 'The picture must be under 4 MB.' }, { status: 413 })
  const { data } = await serverDb().from('videos').select('youtube_id').eq('id', id.data).maybeSingle()
  if (!data?.youtube_id) return Response.json({ error: 'Upload the video first.' }, { status: 409 })
  try {
    await setThumbnail(data.youtube_id, image, type)
    return Response.json({ ok: true })
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : 'YouTube could not be reached.' }, { status: 502 })
  }
}
