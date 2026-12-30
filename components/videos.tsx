import Image from 'next/image'
import Link from 'next/link'
import type { CatalogueItem, Video } from '@/lib/site'

export function Poster({ video, big }: { video: Video; big?: boolean }) {
  return video.youtube_id
    ? <Image src={`https://i.ytimg.com/vi/${video.youtube_id}/hqdefault.jpg`} alt="" fill sizes={big ? '(max-width: 900px) 100vw, 900px' : '400px'} />
    : <span className="poster-words" aria-hidden><b>{String(video.number).padStart(2, '0')}</b></span>
}

export function VideoList({ videos, items }: { videos: Video[]; items: CatalogueItem[] }) {
  return (
    <ol className="videos">
      {videos.map((v) => {
        const n = items.filter((i) => i.video_id === v.id).length
        return (
          <li key={v.id}>
            <Link href={`/videos/${v.slug}`}>
              <span className="poster"><Poster video={v} /></span>
              <span className="number">{String(v.number).padStart(2, '0')}</span>
              <span className="words">
                <strong>{v.title}</strong>
                <span>{v.summary}</span>
                <small>{[v.minutes && `${Math.round(v.minutes)} min`, n && `${n} to take away`].filter(Boolean).join(' · ')}</small>
              </span>
            </Link>
          </li>
        )
      })}
    </ol>
  )
}
