import { after } from 'next/server'
import { z } from 'zod'
import { env } from '@/lib/env'
import { seal, unseal } from '@/lib/crypto'
import { getViewer, serverDb } from '@/lib/supabase'
import { sendChunk, startUpload, uploadProgress, YouTubeError, type ChunkResult } from '@/lib/youtube'
import { CHUNK } from '@/lib/youtube-text'
import { detailsFor } from '@/lib/publishing'

export const maxDuration = 120
const start = z.object({ video: z.uuid(), name: z.string().min(1).max(255), type: z.string().regex(/^video\/[\w.+-]+$/, 'Choose a video file.'), size: z.number().int().positive().max(256 * 2 ** 30) })
const problem = (error: string, status: number) => Response.json({ error }, { status })

async function staff(request: Request) {
  if (request.headers.get('origin') !== new URL(env.siteUrl).origin) return null
  const viewer = await getViewer()
  return viewer?.staff ? viewer : null
}

/** Opens an upload to YouTube for one video. */
export async function POST(request: Request) {
  const viewer = await staff(request)
  if (!viewer) return problem('Staff only', 403)
  const body = start.safeParse(await request.json().catch(() => null))
  if (!body.success) return problem(body.error.issues[0].message, 400)
  const db = serverDb(), b = body.data
  const details = await detailsFor(b.video)
  if (!details) return problem('That video no longer exists.', 404)
  if (details.youtubeId) return problem('This video is already on YouTube. Remove its YouTube link here before uploading a new cut.', 409)
  try {
    const url = await startUpload(details, b.size, b.type)
    await db.from('publish_jobs').update({ status: 'cancelled', finished_at: new Date().toISOString() }).eq('video_id', b.video).eq('status', 'uploading')
    const { data, error } = await db.from('publish_jobs').insert({ video_id: b.video, file_name: b.name, file_type: b.type, file_size: b.size, upload_url_enc: seal(url, env.appSecret!), requested_by: viewer.id }).select('id').single()
    if (error) throw new Error(error.message)
    return Response.json({ job: data.id, chunk: CHUNK })
  } catch (e) {
    return problem(e instanceof Error ? e.message : 'YouTube could not be reached.', e instanceof YouTubeError ? 502 : 500)
  }
}

/** Passes one piece of the file on to YouTube. With no body it asks YouTube how far it got, so a broken upload can carry on. */
export async function PUT(request: Request) {
  if (!(await staff(request))) return problem('Staff only', 403)
  const q = new URL(request.url).searchParams, id = z.uuid().safeParse(q.get('job'))
  if (!id.success) return problem('Unknown upload', 400)
  const db = serverDb()
  const { data: job } = await db.from('publish_jobs').select('*').eq('id', id.data).eq('status', 'uploading').maybeSingle()
  if (!job) return problem('That upload has finished or was replaced.', 409)
  const url = unseal(job.upload_url_enc, env.appSecret!), total = Number(job.file_size)
  const part = await request.arrayBuffer()
  if (part.byteLength > CHUNK) return problem('Piece too large', 413)
  try {
    let result: ChunkResult
    if (!part.byteLength) result = await uploadProgress(url, total)
    else {
      const offset = Number(q.get('offset'))
      if (!Number.isSafeInteger(offset) || offset < 0 || offset + part.byteLength > total) return problem('Wrong position in the file', 400)
      result = await sendChunk(url, part, offset, total)
    }
    if (!result.done) {
      await db.from('publish_jobs').update({ bytes_sent: result.offset }).eq('id', job.id)
      return Response.json(result)
    }
    const { error } = await db.from('videos').update({ youtube_id: result.youtubeId, status: 'ready' }).eq('id', job.video_id)
    await db.from('publish_jobs').update({ status: 'done', bytes_sent: total, upload_url_enc: null, finished_at: new Date().toISOString(), error: error ? `Uploaded as ${result.youtubeId} but not linked: ${error.message}` : null }).eq('id', job.id)
    if (error) return problem(`The video reached YouTube (${result.youtubeId}) but could not be linked here. Paste that ID into the YouTube box.`, 500)
    return Response.json(result)
  } catch (e) {
    const gone = e instanceof YouTubeError && [400, 404, 410].includes(e.status)
    const message = e instanceof Error ? e.message : 'YouTube could not be reached.'
    after(async () => { await db.from('publish_jobs').update(gone ? { status: 'failed', error: message, finished_at: new Date().toISOString() } : { error: message }).eq('id', job.id) })
    return problem(message, gone ? 410 : 502)
  }
}
