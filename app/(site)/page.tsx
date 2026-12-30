import Link from 'next/link'
import { JoinForm } from '@/components/join-form'
import { VideoList } from '@/components/videos'
import { Offers } from '@/components/offers'
import { Headline } from '@/lib/headline'
import { catalogue, getLook, getSettings, liveVideos } from '@/lib/site'
import { getViewer } from '@/lib/supabase'

export default async function Home() {
  const [s, look, videos, items, viewer] = await Promise.all([getSettings(), getLook(), liveVideos(), catalogue(), getViewer()])
  const latest = [...videos].sort((a, b) => b.number - a.number)
  const honest = latest.find((v) => v.what_didnt)
  const counts = { prompt: 0, document: 0, template: 0, link: 0 }
  items.forEach((i) => counts[i.kind]++)
  return (
    <>
      <section className="hero">
        {look.art && <div className="art" aria-hidden dangerouslySetInnerHTML={{ __html: look.art }} />}
        <div className="wrap">
          <div>
            <h1><Headline text={s.headline || s.tagline} /></h1>
            <p className="lead">{s.intro}</p>
            <p className="actions">
              {viewer ? <Link className="button" href="/members">Go to the library</Link> : <Link className="button" href="/join">Join free</Link>}
              <a className="button quiet" href="/go/youtube?from=hero">Subscribe on YouTube</a>
            </p>
          </div>
          {latest.length > 0 && (
            <ol className="hero-index" aria-label="Latest videos">
              {latest.slice(0, 5).map((v) => <li key={v.id}><Link href={`/videos/${v.slug}`}><span>{String(v.number).padStart(2, '0')}</span>{v.title}</Link></li>)}
            </ol>
          )}
        </div>
      </section>

      <section className="wrap band">
        <h2>{videos.length ? 'Start with a job you already have' : 'The first videos are on their way'}</h2>
        {videos.length ? <><VideoList videos={videos.slice(0, 6)} items={items} />{videos.length > 6 && <p><Link href="/videos">See all {videos.length} videos</Link></p>}</> : <p>Join below and we&apos;ll tell you when they arrive.</p>}
      </section>

      {honest && (
        <section className="honest">
          <div className="wrap">
            <h2>{look.findings[1]}</h2>
            <blockquote>{honest.what_didnt}</blockquote>
            <p>Every video has this part. This one is from <Link href={`/videos/${honest.slug}`}>{honest.title}</Link>.</p>
          </div>
        </section>
      )}

      <Offers />

      {s.about && <section className="wrap band about"><h2>{s.presenter ? `Who is ${s.presenter}?` : 'Who is behind this?'}</h2>{s.about.split(/\n{2,}/).map((p) => <p key={p}>{p}</p>)}</section>}

      {!viewer && (
        <section className="join-band">
          <div className="wrap two">
            <div>
              <h2>Take the working files home</h2>
              <p>Membership is free. You get every prompt, document and template from the videos{counts.prompt + counts.document + counts.template > 0 && <>, {counts.prompt + counts.document + counts.template} so far</>}.</p>
            </div>
            <JoinForm />
          </div>
        </section>
      )}
    </>
  )
}
