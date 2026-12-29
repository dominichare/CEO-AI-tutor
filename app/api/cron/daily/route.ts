import { allowedJob } from '@/lib/cron'
import { serverDb } from '@/lib/supabase'
import { syncYouTube } from '@/lib/youtube'

export const maxDuration = 120
/** Once a day: tidy up old data and bring the YouTube figures up to date. */
export async function GET(request: Request) {
  if (!allowedJob(request)) return new Response('Not allowed', { status: 401 })
  const { error } = await serverDb().rpc('housekeeping')
  if (error) console.error('housekeeping', error.message)
  try {
    return Response.json({ housekeeping: !error, youtube: await syncYouTube() }, { status: error ? 500 : 200 })
  } catch (e) {
    console.error('youtube sync', e instanceof Error ? e.message : e)
    return Response.json({ housekeeping: !error, youtube: 'failed' }, { status: 500 })
  }
}
