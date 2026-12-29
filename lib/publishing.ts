import 'server-only'
import { env } from './env'
import { serverDb } from './supabase'
import { buildDescription, trimTags } from './youtube-text'
import { postComment, readVideo, setVisibility, type Details } from './youtube'

export async function detailsFor(videoId: string): Promise<(Details & { youtubeId: string | null }) | null> {
  const { data: v, error } = await serverDb().from('videos').select('*, video_production(*)').eq('id', videoId).maybeSingle()
  if (error) throw new Error(error.message)
  if (!v) return null
  const p = v.video_production
  return {
    youtubeId: v.youtube_id, title: v.title, tags: trimTags(p.tags), synthetic: p.synthetic_media, paid: p.paid_placement,
    description: buildDescription({ slug: v.slug, number: v.number, summary: v.summary, description: p.description, chapters: p.chapters, synthetic: p.synthetic_media, paid: p.paid_placement }, env.siteUrl),
  }
}

/** Posts the prompts under the video once. The comment waits until the video is public, because YouTube refuses it before then. */
async function postFirstComment(videoId: string, youtubeId: string) {
  const db = serverDb()
  const { data: p } = await db.from('video_production').select('first_comment, first_comment_id').eq('video_id', videoId).single()
  if (!p?.first_comment.trim() || p.first_comment_id) return
  // Claim it first, so that two runs can't both post.
  const { data: mine } = await db.from('video_production').update({ first_comment_id: 'posting' }).eq('video_id', videoId).is('first_comment_id', null).select('video_id')
  if (!mine?.length) return
  try {
    await db.from('video_production').update({ first_comment_id: await postComment(youtubeId, p.first_comment) }).eq('video_id', videoId)
  } catch (e) {
    await db.from('video_production').update({ first_comment_id: null }).eq('video_id', videoId)
    throw e
  }
}

export async function release(videoId: string, how: { to: 'public' | 'unlisted' | 'private' } | { at: string }) {
  const db = serverDb(), d = await detailsFor(videoId)
  if (!d?.youtubeId) throw new Error('Upload the video to YouTube first.')
  const asked = 'at' in how ? { privacyStatus: 'private' as const, publishAt: how.at } : { privacyStatus: how.to }
  const got = await setVisibility(d.youtubeId, asked, d.synthetic)
  if (got.privacyStatus !== asked.privacyStatus) throw new Error(`YouTube kept this video ${got.privacyStatus}. Check it in YouTube Studio before trying again.`)
  const change = 'at' in how ? { status: 'scheduled', publish_at: how.at, published_at: null }
    : how.to === 'public' ? { status: 'published', publish_at: null, published_at: new Date().toISOString() }
    : { status: 'ready', publish_at: null, published_at: null }
  const { error } = await db.from('videos').update(change).eq('id', videoId)
  if (error) throw new Error(`YouTube is updated, but this site isn't: ${error.message}`)
  if (!('at' in how) && how.to === 'public') {
    try { await postFirstComment(videoId, d.youtubeId) } catch (e) {
      return `The video is public. The first comment didn't post yet and will be tried again: ${e instanceof Error ? e.message : ''}`
    }
  }
  return 'at' in how ? 'Scheduled.' : how.to === 'public' ? 'The video is public, here and on YouTube.' : `The video is ${how.to} on YouTube and hidden on this site.`
}

/** Scheduled job: marks videos published once YouTube has released them, and posts waiting comments. */
export async function settleReleases() {
  const db = serverDb(), problems: string[] = []
  const { data: due } = await db.from('videos').select('id, number, youtube_id, publish_at').eq('status', 'scheduled').lte('publish_at', new Date().toISOString()).not('youtube_id', 'is', null)
  for (const v of due ?? []) {
    try {
      if ((await readVideo(v.youtube_id))?.privacyStatus === 'public') await db.from('videos').update({ status: 'published', published_at: v.publish_at }).eq('id', v.id)
    } catch (e) { problems.push(`Video ${v.number}: ${e instanceof Error ? e.message : 'failed'}`) }
  }
  const recent = new Date(Date.now() - 7 * 86_400_000).toISOString()
  const { data: waiting } = await db.from('videos').select('id, number, youtube_id, video_production!inner(first_comment, first_comment_id)').eq('status', 'published').gte('published_at', recent)
    .not('youtube_id', 'is', null).neq('video_production.first_comment', '').is('video_production.first_comment_id', null)
  for (const v of waiting ?? []) {
    try { await postFirstComment(v.id, v.youtube_id!) } catch (e) { problems.push(`Comment on video ${v.number}: ${e instanceof Error ? e.message : 'failed'}`) }
  }
  return { due: due?.length ?? 0, comments: waiting?.length ?? 0, problems }
}
