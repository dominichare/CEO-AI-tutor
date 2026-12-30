import { ActionForm, Area, Field, Submit, Tick } from '@/components/form'
import { configured, env } from '@/lib/env'
import { requireAdmin } from '@/lib/guard'
import { allLooks } from '@/lib/looks'
import { must } from '@/lib/result'
import { dateTime, getSettings } from '@/lib/site'
import { serverDb } from '@/lib/supabase'
import { chooseLook, disconnectYouTube, saveSettings, syncNow } from '../actions'

export default async function Settings({ searchParams }: PageProps<'/studio/settings'>) {
  const { db } = await requireAdmin()
  const q = await searchParams
  const [s, looks, { data: conn }, fans] = await Promise.all([getSettings(), allLooks(), serverDb().from('youtube_connection').select('channel_title, channel_handle, connected_at, last_sync_at, last_sync_error').maybeSingle(),
    db.from('youtube_public_subscribers').select('channel_id, title, subscribed_at', { count: 'exact' }).order('subscribed_at', { ascending: false }).limit(20)])
  const checks: [boolean, string, string][] = [
    [configured.database, 'Database', 'Supabase holds everything.'],
    [configured.email, 'Email', 'Needed to send emails to members. Sign-in emails are set up separately, inside Supabase.'],
    [configured.jobs, 'Scheduled jobs', 'Needed for scheduled releases, daily figures and sending emails.'],
    [Boolean(conn), 'YouTube channel', conn ? `${conn.channel_title}, last updated ${dateTime(conn.last_sync_at) || 'never'}.` : configured.youtube ? 'Ready to connect, below.' : 'Google keys are missing.'],
    [env.siteUrl.startsWith('https://'), 'Web address', env.siteUrl],
    [Boolean(s.legal_name && s.legal_address && s.contact_email), 'Legal details', 'Shown in the privacy notice and at the foot of every email.'],
  ]
  return (
    <>
      <h1>Settings</h1>
      {typeof q.done === 'string' && <p className="note">{q.done}</p>}{typeof q.problem === 'string' && <p className="note bad">{q.problem}</p>}
      <section style={{ marginBottom: '2.5rem' }}><h2>Is everything connected?</h2><ul className="checks">{checks.map(([ok, name, why]) => <li key={name}><span className={ok ? 'yes' : 'no'}>{ok ? 'Ready' : 'Not yet'}</span><span><strong>{name}.</strong> {why}</span></li>)}</ul></section>

      <section className="panel">
        <h2>YouTube</h2>
        {conn ? (
          <>
            <p>Connected to <strong>{conn.channel_title}</strong> {conn.channel_handle}. {conn.last_sync_error && <span className="no">Last update failed: {conn.last_sync_error}</span>}</p>
            <ActionForm action={syncNow}><Submit quiet>Update the figures now</Submit></ActionForm>
            <form action="/api/youtube/connect" method="post" style={{ marginBlock: '1rem' }}><Submit quiet>Connect again</Submit></form>
            <details><summary>Subscribers who are public on YouTube ({fans.count ?? 0})</summary><p className="small">YouTube only shows people who chose to be public, and never their email address.</p><ul>{fans.data?.map((x) => <li key={x.channel_id}><a href={`https://www.youtube.com/channel/${x.channel_id}`} rel="noreferrer" target="_blank">{x.title}</a></li>)}</ul></details>
            <details><summary>Disconnect</summary><ActionForm action={disconnectYouTube}><Tick name="sure" value="yes">Disconnect the channel and delete its figures from this site. Videos stay on YouTube.</Tick><Submit quiet>Disconnect</Submit></ActionForm></details>
          </>
        ) : configured.youtube ? <><p>Sign in with the Google account that owns the channel. Managers and editors of a channel can&apos;t connect it.</p><form action="/api/youtube/connect" method="post"><Submit>Connect a channel</Submit></form></> : <p>Add the Google keys first. The steps are in docs/SETUP.md.</p>}
      </section>

      <section style={{ marginBlock: '2.5rem' }}>
        <h2>Look</h2>
        <ActionForm action={chooseLook}>
          <div className="lookbox">{looks.map((l) => <label key={l.slug}><input type="radio" name="look" value={l.slug} defaultChecked={l.slug === s.look} required /> <strong>{l.name}</strong><br /><small>{l.tagline}</small><span className="swatches">{[l.colours.bg, l.colours.surface, l.colours.accent, l.colours.accent2, l.colours.ink].map((c, i) => <i key={i} style={{ background: c }} />)}</span></label>)}</div>
          <Tick name="words" value="yes">Use its name, headline and introduction too</Tick>
          <p className="actions"><Submit name="do" value="use">Use this look</Submit><Submit quiet name="do" value="preview">Preview it, just for me</Submit></p>
        </ActionForm>
      </section>

      <section>
        <h2>Name and words</h2>
        <ActionForm action={saveSettings}>
          <Field label="Name" name="brand_name" defaultValue={s.brand_name} required maxLength={60} /><Field label="Subtitle" name="subtitle" defaultValue={s.subtitle} maxLength={70} hint="Shown beside the name: what it is and who it is for." /><Field label="Search title" name="search_title" defaultValue={s.search_title} maxLength={70} hint="Follows the name in search results and when the site is shared, in the words people search for. Leave empty to use the subtitle." /><Field label="Search description" name="search_description" defaultValue={s.search_description} maxLength={200} hint="The sentence or two under the title in search results." /><Field label="Tagline" name="tagline" defaultValue={s.tagline} maxLength={160} />
          <Field label="Home page headline" name="headline" defaultValue={s.headline} maxLength={200} hint="Leave empty to use the tagline. ~~word~~ crosses a word out and **word** picks it out." /><Area label="Home page introduction" name="intro" defaultValue={s.intro} />
          <Field label="Presenter" name="presenter" defaultValue={s.presenter} /><Area label="About the presenter" name="about" defaultValue={s.about} rows={6} />
          <Field label="Contact email" name="contact_email" type="email" defaultValue={s.contact_email} /><Field label="Legal name" name="legal_name" defaultValue={s.legal_name} hint="You or your company, as the people responsible for members’ data." /><Field label="Postal address" name="legal_address" defaultValue={s.legal_address} />
          <Submit>Save</Submit>
        </ActionForm>
      </section>
    </>
  )
}
