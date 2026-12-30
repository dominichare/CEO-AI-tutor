import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ActionForm, Area, Choice, Field, Submit, Tick } from '@/components/form'
import { ThumbnailPicker, Uploader } from '@/components/uploader'
import { requireStaff } from '@/lib/guard'
import { detailsFor } from '@/lib/publishing'
import { must } from '@/lib/result'
import { dateTime, KIND } from '@/lib/site'
import { serverDb } from '@/lib/supabase'
import { addResource, linkYouTube, moveVideo, pushDetails, releaseVideo, removeResource, saveVideo } from '../../actions'

export default async function Video({ params }: PageProps<'/studio/videos/[id]'>) {
  const { db } = await requireStaff()
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const { data: v } = await db.from('videos').select('*, video_production(*), resources(*)').eq('id', id).maybeSingle()
  if (!v) notFound()
  const p = v.video_production, server = serverDb()
  const [{ data: conn }, preview, jobs] = await Promise.all([
    server.from('youtube_connection').select('channel_title').maybeSingle(), detailsFor(id),
    server.from('publish_jobs').select('id, status, file_name, error, created_at').eq('video_id', id).order('created_at', { ascending: false }).limit(3).then(must),
  ])
  const live = v.status === 'published', scheduled = v.status === 'scheduled', hidden = <input type="hidden" name="id" value={v.id} />
  const resources = [...v.resources].sort((a, b) => a.position - b.position)
  return (
    <>
      <p className="crumb"><Link href="/studio/videos">Videos</Link></p>
      <div className="bar-row"><h1>{v.number}. {v.title}</h1><span className="tag">{v.status}{scheduled && `, ${dateTime(v.publish_at)}`}</span></div>

      <section className="panel">
        <h2>Send to YouTube</h2>
        {!conn && <p>Connect a channel in <Link href="/studio/settings">Settings</Link> before you can upload from here.</p>}
        {conn && !v.youtube_id && <><p>Goes to {conn.channel_title}. It arrives as private, so nobody sees it until you choose below. Save the details first, because they go up with it.</p><Uploader video={v.id} /></>}
        {conn && v.youtube_id && (
          <div className="stack">
            <p>On YouTube: <a href={`https://studio.youtube.com/video/${v.youtube_id}/edit`} target="_blank" rel="noreferrer">check it in YouTube Studio</a></p>
            {!live && <ThumbnailPicker video={v.id} />}
            {/* One form throughout, so its message is still there after the buttons change. */}
            <ActionForm action={releaseVideo}>
              {hidden}
              {!live && <div className="form-grid"><Field label="Date and time (UK)" name="at" type="datetime-local" /><Submit quiet name="how" value="schedule">{scheduled ? 'Change the time' : 'Schedule it'}</Submit></div>}
              <div className="actions">
                {!live && <Submit name="how" value="public">Make it public now</Submit>}
                {(live || scheduled) && <Submit quiet name="how" value="private">{live ? 'Take it down (make private)' : 'Cancel the schedule'}</Submit>}
              </div>
            </ActionForm>
            <ActionForm action={pushDetails}>{hidden}<Submit quiet>Update title and description on YouTube</Submit></ActionForm>
          </div>
        )}
        {jobs.filter((j) => j.error).map((j) => <p key={j.id} className="note bad">{dateTime(j.created_at)}, {j.file_name}: {j.error}</p>)}
        <details><summary>Exactly what YouTube will show</summary><p><strong>{preview?.title}</strong></p><pre>{preview?.description}</pre></details>
        <details><summary>The video is already on YouTube</summary><ActionForm action={linkYouTube}>{hidden}<Field label="YouTube link" name="youtube" defaultValue={v.youtube_id ?? ''} /><Submit quiet>Link it</Submit></ActionForm></details>
      </section>

      {!live && !scheduled && <ActionForm action={moveVideo} className="form-grid">{hidden}<Choice label="Stage" name="status" defaultValue={v.status} options={[['idea', 'Idea'], ['scripted', 'Scripted'], ['production', 'In production'], ['ready', 'Ready'], ['archived', 'Archived']]} /><Submit quiet>Move</Submit></ActionForm>}

      <h2 style={{ marginTop: '2rem' }}>Details</h2>
      <ActionForm action={saveVideo}>
        {hidden}
        <div className="form-grid"><Field label="Title" name="title" defaultValue={v.title} required maxLength={100} /><Field label="Web address ending" name="slug" defaultValue={v.slug} required pattern="[a-z0-9]+(-[a-z0-9]+)*" /></div>
        <div className="form-grid"><Field label="Number" name="number" type="number" min={1} defaultValue={v.number} required /><Field label="Level" name="level" defaultValue={v.level} /><Field label="Length in minutes" name="minutes" type="number" step="0.1" min={0} defaultValue={v.minutes ?? ''} /></div>
        <Area label="One-line summary" name="summary" defaultValue={v.summary} rows={2} />
        <Area label="What worked" name="what_worked" defaultValue={v.what_worked} rows={3} />
        <Area label="What didn’t" name="what_didnt" defaultValue={v.what_didnt} rows={3} />
        <Area label="The tension" name="the_tension" defaultValue={v.the_tension} rows={3} />
        <Area label="More for the YouTube description" name="description" defaultValue={p.description} hint="The summary, the link to this site, the chapters and the AI notice are added for you." />
        <Area label="Chapters" name="chapters" defaultValue={p.chapters} placeholder={'0:00 The job\n0:45 The prompt'} hint="Start at 0:00, one per line, at least three." />
        <Area label="First comment" name="first_comment" defaultValue={p.first_comment} hint={p.first_comment_id && p.first_comment_id !== 'posting' ? 'Already posted. Changes here won’t alter it.' : 'Posted for you when the video goes public. Pin it yourself in YouTube, which doesn’t let us do that.'} />
        <Field label="Tags, separated by commas" name="tags" defaultValue={p.tags.join(', ')} />
        <Tick name="synthetic_media" value="yes" defaultChecked={p.synthetic_media}>Uses an AI version of a real person’s face or voice (YouTube requires us to say so)</Tick>
        <Tick name="paid_placement" value="yes" defaultChecked={p.paid_placement}>Includes a paid promotion</Tick>
        <Area label="Script" name="script" defaultValue={p.script} rows={14} hint="Only the team can see this." />
        <Submit>Save details</Submit>
      </ActionForm>

      <h2 style={{ marginTop: '2.5rem' }}>Prompts, documents and templates</h2>
      <div className="scroll"><table><thead><tr><th>Title</th><th>Kind</th><th>Who can open it</th><th>Ready</th><th></th></tr></thead><tbody>
        {resources.map((r) => <tr key={r.id}><td>{r.title}</td><td>{KIND[r.kind as keyof typeof KIND]}</td><td>{({ public: 'Everyone', member: 'Members', paid: 'Paid members' } as Record<string, string>)[r.access]}</td><td>{r.body || r.url || r.storage_path ? 'Yes' : 'Coming soon'}</td><td><form action={removeResource}><input type="hidden" name="id" value={r.id} /><Submit quiet>Remove</Submit></form></td></tr>)}
      </tbody></table></div>
      <div className="panel" style={{ marginTop: '1.25rem' }}>
        <h2>Add one</h2>
        <ActionForm action={addResource} resetOnOk>
          <input type="hidden" name="video_id" value={v.id} />
          <div className="form-grid"><Field label="Title" name="title" required maxLength={200} /><Choice label="Kind" name="kind" options={Object.entries(KIND)} /><Choice label="Who can open it" name="access" defaultValue="member" options={[['public', 'Everyone'], ['member', 'Members, free'], ['paid', 'Paid members']]} /></div>
          <Field label="Short description" name="description" />
          <Area label="Prompt text" name="body" />
          <Field label="Or a link" name="url" type="url" placeholder="https://" />
          <label className="field"><span>Or a file, up to 4 MB</span><input type="file" name="file" /><small>Leave all three empty to show it as coming soon.</small></label>
          <Submit>Add</Submit>
        </ActionForm>
      </div>
    </>
  )
}
