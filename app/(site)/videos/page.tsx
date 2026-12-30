import type { Metadata } from 'next'
import { VideoList } from '@/components/videos'
import { catalogue, liveVideos } from '@/lib/site'

export const metadata: Metadata = { title: 'Videos' }

export default async function Videos() {
  const [videos, items] = await Promise.all([liveVideos(), catalogue()])
  const levels = [...new Set(videos.map((v) => v.level))]
  return (
    <div className="wrap page">
      <h1>Videos</h1>
      <p className="lead">They build on each other, so if you&apos;re new, start at the top.</p>
      {!videos.length && <p>The first ones are on their way.</p>}
      {levels.map((level) => (
        <section key={level} className="band"><h2>{level}</h2><VideoList videos={videos.filter((v) => v.level === level)} items={items} /></section>
      ))}
    </div>
  )
}
