import type { Metadata } from 'next'
import Link from 'next/link'
import { ResourceCard, type OpenResource } from '@/components/resource'
import { requireMember } from '@/lib/guard'
import { must } from '@/lib/result'
import { catalogue, KIND, liveVideos } from '@/lib/site'
import { userDb } from '@/lib/supabase'

export const metadata: Metadata = { title: 'Prompts and documents' }

export default async function Members({ searchParams }: PageProps<'/members'>) {
  await requireMember()
  const q = await searchParams
  const kind = typeof q.kind === 'string' && q.kind in KIND ? q.kind : ''
  const find = typeof q.q === 'string' ? q.q.trim().toLowerCase().slice(0, 100) : ''
  const [videos, items, db] = await Promise.all([liveVideos(), catalogue(), userDb()])
  const open = new Map((must(await db.from('resources').select('id, body, url, storage_path')) as OpenResource[]).map((r) => [r.id, r]))
  const shown = items.filter((i) => (!kind || i.kind === kind) && (!find || `${i.title} ${i.description} ${open.get(i.id)?.body ?? ''}`.toLowerCase().includes(find)))
  const groups = [...videos.map((v) => ({ v, list: shown.filter((i) => i.video_id === v.id) })), { v: null, list: shown.filter((i) => !i.video_id) }].filter((g) => g.list.length)
  return (
    <div className="wrap page">
      <h1>Prompts and documents</h1>
      <form className="filters" role="search">
        <label className="field"><span>Search</span><input name="q" type="search" defaultValue={find} /></label>
        <label className="field"><span>Show</span><select name="kind" defaultValue={kind}><option value="">Everything</option>{Object.entries(KIND).map(([k, t]) => <option key={k} value={k}>{t}s</option>)}</select></label>
        <button className="button quiet">Show</button>
      </form>
      {!groups.length && <p>{find || kind ? 'Nothing matches that. Try a shorter word.' : 'The first prompts arrive with the first video.'}</p>}
      {groups.map(({ v, list }) => (
        <section key={v?.id ?? 'general'} className="band">
          <h2>{v ? <Link href={`/videos/${v.slug}`}>{v.number}. {v.title}</Link> : 'For any video'}</h2>
          {list.map((i) => <ResourceCard key={i.id} item={i} open={open.get(i.id)} />)}
        </section>
      ))}
    </div>
  )
}
