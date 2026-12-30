import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { after } from 'next/server'
import { Player } from '@/components/bits'
import { ResourceCard, type OpenResource } from '@/components/resource'
import { Poster } from '@/components/videos'
import { must } from '@/lib/result'
import { catalogue, date, getLook, liveVideos } from '@/lib/site'
import { getViewer, userDb } from '@/lib/supabase'

const find = async (slug: string) => (await liveVideos()).find((v) => v.slug === slug)

export async function generateMetadata({ params }: PageProps<'/videos/[slug]'>): Promise<Metadata> {
  const v = await find((await params).slug)
  return v ? { title: v.title, description: v.summary } : {}
}

export default async function VideoPage({ params }: PageProps<'/videos/[slug]'>) {
  const { slug } = await params
  const video = await find(slug)
  if (!video) notFound()
  const [viewer, all, videos, db, look] = await Promise.all([getViewer(), catalogue(), liveVideos(), userDb(), getLook()])
  const open = new Map((must(await db.from('resources').select('id, body, url, storage_path').eq('video_id', video.id)) as OpenResource[]).map((r) => [r.id, r]))
  const items = all.filter((i) => i.video_id === video.id)
  const locked = items.filter((i) => i.ready && !open.has(i.id))
  const next = videos.find((v) => v.number > video.number)
  if (viewer) after(async () => { await db.rpc('record_my_event', { p_kind: 'video_opened', p_detail: { video: video.number } }) })
  return (
    <article className="wrap page">
      <p className="crumb"><Link href="/videos">Videos</Link> / {video.level}</p>
      <h1>{video.title}</h1>
      <p className="lead">{video.summary}</p>
      {video.youtube_id
        ? <Player id={video.youtube_id} title={video.title} poster={<Poster video={video} big />} />
        : <p className="note">The video itself isn&apos;t up yet.</p>}
      <p className="small">{[`Video ${video.number}`, video.minutes && `${Math.round(video.minutes)} minutes`, date(video.published_at)].filter(Boolean).join(' · ')}</p>

      {(video.what_worked || video.what_didnt || video.the_tension) && (
        <section className="verdict">
          {video.what_worked && <div><h2>{look.findings[0]}</h2><p>{video.what_worked}</p></div>}
          {video.what_didnt && <div><h2>{look.findings[1]}</h2><p>{video.what_didnt}</p></div>}
          {video.the_tension && <div><h2>{look.findings[2]}</h2><p>{video.the_tension}</p></div>}
        </section>
      )}

      {items.length > 0 && (
        <section className="band">
          <h2>Take it away</h2>
          {items.map((i) => <ResourceCard key={i.id} item={i} open={open.get(i.id)} />)}
          {!viewer && locked.some((l) => l.access === 'member') && <p className="actions"><Link className="button" href={`/join?next=/videos/${video.slug}`}>Join free to open everything</Link> <Link href={`/sign-in?next=/videos/${video.slug}`}>I&apos;m already a member</Link></p>}
        </section>
      )}
      {next && <p className="next">Next: <Link href={`/videos/${next.slug}`}>{next.title}</Link></p>}
      <p className="next">Want to do this with your team? <Link href="/work-with-us?about=workshop">Ask about a workshop</Link>.</p>
    </article>
  )
}
