import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ActionForm, Area, Choice, Field, Submit, Tick } from '@/components/form'
import { requireStaff } from '@/lib/guard'
import { must } from '@/lib/result'
import { dateTime } from '@/lib/site'
import { STAGES } from '@/lib/stages'
import { addNote, deletePerson, savePerson, setRole } from '../../actions'

const DID: Record<string, string> = { joined: 'Asked to join', confirmed: 'Confirmed their email', signed_in: 'Signed in', video_opened: 'Opened a video', resource_opened: 'Used', consent_given: 'Asked for emails', consent_withdrawn: 'Stopped emails', enquiry: 'Sent an enquiry' }

export default async function Person({ params }: PageProps<'/studio/people/[id]'>) {
  const { db, viewer } = await requireStaff()
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const { data: c } = await db.from('contacts').select('*').eq('id', id).maybeSingle()
  if (!c) notFound()
  const [notes, events, deals, { data: profile }] = await Promise.all([
    db.from('contact_notes').select('id, body, created_at').eq('contact_id', id).order('created_at', { ascending: false }).then(must),
    db.from('contact_events').select('id, kind, detail, created_at').eq('contact_id', id).order('created_at', { ascending: false }).limit(50).then(must),
    db.from('deals').select('id, title, stage').eq('contact_id', id).then(must),
    db.from('profiles').select('role, plan').eq('contact_id', id).maybeSingle(),
  ])
  const hidden = <input type="hidden" name="id" value={c.id} />
  return (
    <>
      <p className="crumb"><Link href="/studio/people">People</Link></p>
      <h1>{c.full_name || c.email}</h1>
      <p><a href={`mailto:${c.email}`}>{c.email}</a>{c.confirmed_at ? '' : ' (not confirmed, so this may not be theirs)'}. Came from {c.source}{c.utm_campaign && `, link ${c.utm_campaign}`}. {c.marketing_consent ? `Asked for emails on ${dateTime(c.consent_at)}, ${c.consent_source}.` : 'Has not asked for marketing emails.'}</p>
      <div className="split">
        <section>
          <h2>Details</h2>
          <ActionForm action={savePerson}>{hidden}<Field label="Name" name="full_name" defaultValue={c.full_name ?? ''} /><Field label="Organisation" name="organisation" defaultValue={c.organisation ?? ''} /><Field label="Role" name="job_title" defaultValue={c.job_title ?? ''} /><Choice label="Stage" name="stage" defaultValue={c.stage} options={STAGES} /><Field label="Tags, separated by commas" name="tags" defaultValue={c.tags.join(', ')} />{c.youtube_handle && <p>YouTube: {c.youtube_handle}</p>}<Submit>Save</Submit></ActionForm>
          {deals.length > 0 && <><h3 style={{ marginTop: '1.5rem' }}>Opportunities</h3><ul>{deals.map((d) => <li key={d.id}><Link href={`/studio/deals#${d.id}`}>{d.title}</Link> ({d.stage})</li>)}</ul></>}
        </section>
        <section>
          <h2>Notes</h2>
          <ActionForm action={addNote} resetOnOk>{hidden}<Area label="New note" name="body" hint="They can ask to see this, so write it as if they will." /><Submit quiet>Add note</Submit></ActionForm>
          <ul className="notes">{notes.map((n) => <li key={n.id}><small>{dateTime(n.created_at)}</small>{'\n'}{n.body}</li>)}</ul>
          <h2>What they&apos;ve done</h2>
          <ul className="notes">{events.map((e) => <li key={e.id}><small>{dateTime(e.created_at)}</small> {DID[e.kind]}{e.detail?.title ? `: ${e.detail.title}` : e.detail?.video ? ` ${e.detail.video}` : ''}</li>)}{!events.length && <li>Nothing yet.</li>}</ul>
        </section>
      </div>
      {viewer.role === 'admin' && (
        <div className="split">
          {profile && <section className="panel"><h2>Access</h2><ActionForm action={setRole}>{hidden}<Choice label="Role" name="role" defaultValue={profile.role} options={[['member', 'Member'], ['editor', 'Editor: can use the studio'], ['admin', 'Admin: can also change settings']]} /><Choice label="Membership" name="plan" defaultValue={profile.plan} options={[['member', 'Free'], ['paid', 'Paid']]} /><Submit quiet>Change access</Submit></ActionForm></section>}
          <section className="panel"><h2>Delete</h2><ActionForm action={deletePerson}>{hidden}<Tick name="sure" value="yes">Delete this person, their account and all their notes for good</Tick><Submit quiet>Delete</Submit></ActionForm></section>
        </div>
      )}
    </>
  )
}
