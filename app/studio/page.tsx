import Link from 'next/link'
import { Columns } from '@/components/columns'
import { requireStaff } from '@/lib/guard'
import { must } from '@/lib/result'
import { bucketDays } from '@/lib/periods'
import { dateTime, getSettings } from '@/lib/site'
import { serverDb } from '@/lib/supabase'

const RANGES = [7, 28, 90, 365]
type Funnel = Record<'visitor_days' | 'from_youtube' | 'subscribe_clicks' | 'joined' | 'confirmed' | 'engaged' | 'returned' | 'leads' | 'customers' | 'consented' | 'members', number> & { by_source: { source: string; visitor_days: number; joined: number }[]; by_campaign: { campaign: string; joined: number }[] }

// From 1 February 2027 YouTube asks for these before it shares advertising income.
const PARTNER = { subscribers: 1000, hours: 8000 }

export default async function Dashboard({ searchParams }: PageProps<'/studio'>) {
  const { db } = await requireStaff()
  const asked = Number((await searchParams).days), days = RANGES.includes(asked) ? asked : 28
  const to = new Date(), from = new Date(to.getTime() - days * 86_400_000), since = from.toISOString().slice(0, 10)
  const yearAgo = new Date(to.getTime() - 365 * 86_400_000).toISOString().slice(0, 10)
  const [settings, f, year, totals, stats, income, costs, conn] = await Promise.all([
    getSettings(),
    db.rpc('funnel', { p_from: from.toISOString(), p_to: to.toISOString() }).then((r) => must(r) as Funnel),
    db.from('youtube_channel_daily').select('day, views, minutes_watched, subscribers_gained, subscribers_lost, revenue, ad_revenue').gte('day', yearAgo).order('day').then(must),
    db.from('youtube_channel_totals').select('subscribers, day').order('day', { ascending: false }).limit(1).maybeSingle().then((r) => r.data),
    db.from('videos').select('id, number, title, status, youtube_video_stats(*)').in('status', ['published', 'scheduled', 'ready']).order('number').then(must),
    db.from('income').select('amount, kind').gte('received_on', since).then(must),
    db.from('costs').select('amount').gte('spent_on', since).then(must),
    serverDb().from('youtube_connection').select('channel_title, last_sync_at, last_sync_error, revenue_available').maybeSingle().then((r) => r.data),
  ])
  const daily = year.filter((d) => d.day >= since)
  const sum = (rows: Record<string, unknown>[], k: string) => rows.reduce((n, r) => n + Number(r[k] ?? 0), 0)
  const n = (v: number) => v.toLocaleString('en-GB'), money = (v: number) => v.toLocaleString('en-GB', { style: 'currency', currency: settings.currency })
  const paid = daily.some((d) => d.revenue !== null), youtubeMoney = sum(daily, 'revenue')
  const streams = new Map<string, number>()
  if (paid) streams.set('YouTube', youtubeMoney)
  income.forEach((i) => streams.set(i.kind, (streams.get(i.kind) ?? 0) + Number(i.amount)))
  const inTotal = [...streams.values()].reduce((a, b) => a + b, 0), outTotal = sum(costs, 'amount')
  const hours = Math.round(sum(year, 'minutes_watched') / 60)
  const stages = [['Visits', f.visitor_days], ['Asked to join', f.joined], ['Members', f.confirmed], ['Used something', f.engaged], ['Came back', f.returned], ['Enquired', f.leads], ['Customers', f.customers]] as const
  const widest = Math.max(1, ...stages.map((s) => s[1]))
  const share = (i: number) => (i && stages[0][1] && i < 3 && stages[i - 1][1] ? `${Math.round((stages[i][1] / stages[i - 1][1]) * 100)}% of the step above` : i >= 3 && stages[2][1] ? `${Math.round((stages[i][1] / stages[2][1]) * 100)}% of members` : '')
  const points = (k: 'views' | 'revenue') => bucketDays(daily.map((d) => ({ day: d.day, value: Number(d[k] ?? 0) })), days)

  return (
    <>
      <div className="bar-row">
        <h1>Dashboard</h1>
        <nav className="range" aria-label="Period">{RANGES.map((r) => <Link key={r} href={`/studio?days=${r}`} aria-current={r === days ? 'true' : undefined}>{r === 365 ? 'A year' : `${r} days`}</Link>)}</nav>
      </div>
      {!conn && <p className="note">No YouTube channel is connected, so the YouTube figures are empty. <Link href="/studio/settings">Connect one in Settings</Link>.</p>}
      {conn?.last_sync_error && <p className="note bad">The last YouTube update didn&apos;t work: {conn.last_sync_error}</p>}

      <section className="tiles" aria-label="Headlines">
        <div><p>YouTube views</p><b>{daily.length ? n(sum(daily, 'views')) : '–'}</b><small>reported by YouTube</small></div>
        <div><p>YouTube subscribers</p><b>{totals?.subscribers != null ? n(totals.subscribers) : '–'}</b><small>{daily.length ? `${n(sum(daily, 'subscribers_gained'))} gained, ${n(sum(daily, 'subscribers_lost'))} lost` : 'reported by YouTube'}</small></div>
        <div><p>Members</p><b>{n(f.members)}</b><small>{n(f.confirmed)} new, {n(f.consented)} want emails</small></div>
        <div><p>Income less costs</p><b>{money(inTotal - outTotal)}</b><small>{money(inTotal)} in, {money(outTotal)} out</small></div>
        <div><p>YouTube revenue</p><b>{paid ? money(youtubeMoney) : 'Not yet'}</b><small>{paid ? `${money(sum(daily, 'ad_revenue'))} of it from adverts` : 'channel isn’t eligible yet'}</small></div>
      </section>

      <div className="split">
        <section>
          <h2>From view to customer</h2>
          <ol className="funnel">
            <li><span>YouTube views</span><span className="track"><b>{daily.length ? n(sum(daily, 'views')) : '–'}</b><small>from YouTube, not drawn to scale</small></span></li>
            <li><span>New subscribers</span><span className="track"><b>{daily.length ? n(sum(daily, 'subscribers_gained')) : '–'}</b><small>from YouTube</small></span></li>
            {stages.map(([name, value], i) => <li key={name} className={i ? undefined : 'first'}><span>{name}</span><span className="track"><i style={{ width: `${(value / widest) * 55}%` }} /><b>{n(value)}</b><small>{share(i)}</small></span></li>)}
          </ol>
          <p className="small">Everything from visits down is counted by this site. A visit is one person on one day. {n(f.from_youtube)} visits came from YouTube, and {n(f.subscribe_clicks)} people pressed subscribe here. YouTube&apos;s own figures stay separate because its rules don&apos;t allow new measures to be made from them.</p>
        </section>
        <section>
          <h2>YouTube views</h2>
          {daily.length ? <Columns title="Views" points={points('views')} /> : <p>Nothing to show yet.</p>}
        </section>
      </div>

      <div className="split">
        <section>
          <h2>Where members come from</h2>
          {f.by_source.length ? <div className="scroll"><table><thead><tr><th>Source</th><th className="num">Visits</th><th className="num">Asked to join</th></tr></thead><tbody>{f.by_source.map((s) => <tr key={s.source}><td>{({ youtube: 'YouTube', linkedin: 'LinkedIn', google: 'Google', direct: 'Came straight here' } as Record<string, string>)[s.source] ?? s.source}</td><td className="num">{n(s.visitor_days)}</td><td className="num">{n(s.joined)}</td></tr>)}</tbody></table></div> : <p>No visits yet.</p>}
          {f.by_campaign.length > 0 && <><h3 style={{ marginTop: '1.5rem' }}>Links that brought them</h3><div className="scroll"><table><tbody>{f.by_campaign.map((c) => <tr key={c.campaign}><td>{c.campaign}</td><td className="num">{n(c.joined)}</td></tr>)}</tbody></table></div></>}
        </section>
        <section>
          <h2>{paid ? 'YouTube revenue' : 'Before YouTube shares revenue'}</h2>
          {paid ? <Columns title="Revenue" points={points('revenue')} money={settings.currency} /> : (
            <>
              <p>YouTube shares advertising income once a channel has both of these.</p>
              <p><label>Subscribers: {n(totals?.subscribers ?? 0)} of {n(PARTNER.subscribers)}<progress max={PARTNER.subscribers} value={totals?.subscribers ?? 0} /></label></p>
              <p><label>Hours watched in a year: {n(hours)} of {n(PARTNER.hours)}<progress max={PARTNER.hours} value={hours} /></label></p>
              <p className="small">The hours are all watch time. YouTube leaves some of it out, such as Shorts, so its own count in YouTube Studio may be lower.</p>
            </>
          )}
          <h3 style={{ marginTop: '1.5rem' }}>Income by stream</h3>
          {streams.size ? <div className="scroll"><table><tbody>{[...streams].sort((a, b) => b[1] - a[1]).map(([k, v]) => <tr key={k}><td>{k[0].toUpperCase() + k.slice(1)}</td><td className="num">{money(v)}</td></tr>)}</tbody></table></div> : <p>None recorded in this period.</p>}
        </section>
      </div>

      <section>
        <h2>Every video, since it went up</h2>
        <div className="scroll"><table>
          <thead><tr><th>Video</th><th>Status</th><th className="num">Views</th><th className="num">Watched to</th><th className="num">Subscribers</th><th className="num">Likes</th><th className="num">Comments</th>{conn?.revenue_available && <th className="num">Revenue</th>}</tr></thead>
          <tbody>{stats.map((v) => {
            const y = (Array.isArray(v.youtube_video_stats) ? v.youtube_video_stats[0] : v.youtube_video_stats) as Record<string, number | null> | null
            const show = (x: number | null | undefined, after = '') => (x == null ? '–' : n(Number(x)) + after)
            return <tr key={v.id}><td><Link href={`/studio/videos/${v.id}`}>{v.number}. {v.title}</Link></td><td>{v.status}</td><td className="num">{show(y?.views)}</td><td className="num">{show(y?.avg_view_percent, '%')}</td><td className="num">{show(y?.subscribers_gained)}</td><td className="num">{show(y?.likes)}</td><td className="num">{show(y?.comments)}</td>{conn?.revenue_available && <td className="num">{y?.revenue == null ? '–' : money(Number(y.revenue))}</td>}</tr>
          })}</tbody>
        </table></div>
        <p className="small" style={{ marginTop: '1rem' }}>{conn ? `YouTube figures from ${conn.channel_title}, last updated ${dateTime(conn.last_sync_at) || 'never'}. The latest two or three days are always incomplete.` : 'YouTube figures appear after a channel is connected.'} How many people click the thumbnail, and how many are still watching at 30 seconds, are only shown in YouTube Studio.</p>
      </section>
    </>
  )
}
