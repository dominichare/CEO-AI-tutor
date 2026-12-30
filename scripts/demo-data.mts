// Fills a LOCAL database with invented people and figures, to try the studio out. Refuses to touch a real one.
import { createClient } from '@supabase/supabase-js'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url)) throw new Error('This only runs against a local database.')
const db = createClient(url, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } })
const ok = <T,>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data! }
let seed = 7
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)]
const ago = (days: number) => new Date(Date.now() - days * 86_400_000)

const videos = ok(await db.from('videos').select('id, number').order('number').limit(9))
for (const [i, v] of videos.entries()) {
  const live = i < 7
  ok(await db.from('videos').update(live ? { status: 'published', published_at: ago(84 - i * 12).toISOString(), what_worked: 'The first answer was usable, and the team kept doing it without being asked.', what_didnt: 'The first version was three pages long. Nobody read it, including me, until we cut it to one.', the_tension: 'It saves an hour a week, but only if someone checks the names and dates.' } : i === 7 ? { status: 'scheduled', publish_at: ago(-3).toISOString() } : { status: 'production' }).eq('id', v.id).select('id'))
  if (live) ok(await db.from('youtube_video_stats').upsert({ video_id: v.id, views: Math.round(5200 / (i + 1) + rand() * 900), likes: Math.round(210 / (i + 1)), comments: Math.round(38 / (i + 1)), minutes_watched: Math.round(15000 / (i + 1)), avg_view_percent: 41 + Math.round(rand() * 18), subscribers_gained: Math.round(160 / (i + 1)), revenue: null }).select('video_id'))
}
ok(await db.from('youtube_channel_daily').upsert(Array.from({ length: 88 }, (_, i) => {
  const age = 90 - i, bump = i % 12 < 3 ? 2.2 : 1, views = Math.round((40 + i * 2.1) * bump * (0.8 + rand() * 0.4))
  return { day: ago(age).toISOString().slice(0, 10), views, engaged_views: Math.round(views * 0.8), minutes_watched: Math.round(views * 2.7), subscribers_gained: Math.round(views * 0.03), subscribers_lost: Math.round(rand() * 1.4), likes: Math.round(views * 0.04), comments: Math.round(views * 0.006), shares: Math.round(views * 0.004), revenue: null, ad_revenue: null }
})).select('day'))
ok(await db.from('youtube_channel_totals').upsert({ day: new Date().toISOString().slice(0, 10), subscribers: 413, views: 14210, videos: 7 }).select('day'))

const first = ['Alex', 'Priya', 'Tom', 'Marta', 'Joe', 'Sam', 'Ines', 'Callum', 'Ruth', 'Dev'], last = ['Morgan', 'Nair', 'Ellery', 'Lind', 'Abara', 'Okafor', 'Reyes', 'Shaw', 'Begum', 'Hart']
const people = Array.from({ length: 64 }, (_, i) => {
  const name = `${first[i % 10]} ${last[Math.floor(i / 10 + i) % 10]}`, made = ago(rand() * 84), confirmed = rand() < 0.82, r = rand()
  const stage = !confirmed ? 'subscriber' : r < 0.06 ? 'customer' : r < 0.16 ? 'lead' : r < 0.6 ? 'engaged' : 'member'
  const source = pick(['youtube', 'youtube', 'youtube', 'linkedin', 'direct', 'google'])
  const consent = rand() < 0.6
  return { email: `person${i + 1}@example.com`, full_name: name, organisation: pick(['Example Estate', 'Larkfield Trust', 'Harbour Museum', 'Northgate Housing', null]), job_title: pick(['Chief executive', 'Managing director', 'Chief of staff', 'Marketing director']), stage, source, utm_campaign: source === 'youtube' ? `v0${1 + Math.floor(rand() * 7)}` : null, utm_medium: source === 'youtube' ? 'description' : null, created_at: made.toISOString(), confirmed_at: confirmed ? made.toISOString() : null, last_seen_at: confirmed && rand() < 0.5 ? ago(rand() * 6).toISOString() : null, marketing_consent: consent, consent_at: consent ? made.toISOString() : null, consent_wording: consent ? 'Example' : null, consent_source: consent ? 'join form' : null }
})
const saved = ok(await db.from('contacts').upsert(people, { onConflict: 'email' }).select('id, stage, created_at, organisation'))
ok(await db.from('contact_events').insert(saved.filter((c) => ['engaged', 'lead', 'customer'].includes(c.stage)).map((c) => ({ contact_id: c.id, kind: 'resource_opened', detail: { title: 'The interview' }, created_at: c.created_at }))).select('id'))
ok(await db.from('site_events').insert(Array.from({ length: 900 }, (_, i) => { const source = pick(['youtube', 'youtube', 'youtube', 'direct', 'linkedin', 'google']); return { kind: i % 11 === 0 ? 'subscribe_click' : 'page_view', path: '/', source, visitor_day: `demo-${Math.floor(i / 2.2)}`, created_at: ago(rand() * 84).toISOString() } })).select('id').limit(1))
const leads = saved.filter((c) => c.stage === 'lead' || c.stage === 'customer')
ok(await db.from('deals').insert([
  { title: 'Sponsorship: note-taking app', kind: 'sponsorship', stage: 'talking', value: 1500, next_step: 'Send the audience figures', next_date: ago(-4).toISOString().slice(0, 10) },
  ...leads.slice(0, 4).map((c, i) => ({ contact_id: c.id, title: `${i % 2 ? 'Workshop' : 'Consultancy'}: ${c.organisation ?? 'private client'}`, kind: i % 2 ? 'workshop' : 'consultancy', stage: ['new', 'proposal', 'won', 'talking'][i], value: 1200 + i * 800, next_step: 'Arrange a call' })),
]).select('id'))
ok(await db.from('income').insert([{ received_on: ago(20).toISOString().slice(0, 10), kind: 'workshop', amount: 1200, description: 'Half-day workshop' }, { received_on: ago(9).toISOString().slice(0, 10), kind: 'sponsorship', amount: 750, description: 'Video 6' }]).select('id'))
ok(await db.from('costs').insert([{ spent_on: ago(30).toISOString().slice(0, 10), amount: 60, description: 'Hosting and database' }, { spent_on: ago(25).toISOString().slice(0, 10), amount: 95, description: 'Avatar and voice tools' }]).select('id'))
console.log('Invented data loaded.')
